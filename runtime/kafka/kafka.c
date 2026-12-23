// What `kafka.blood` asks of librdkafka.
//
// Blood sees numbers and bytes and never a pointer it could follow. A client is opened once for what it is told to
// connect with, and kept. A reader is a client of its own for each route and topic, and reads ahead by itself.
//
// Where a route has read to is in the app's database. So no consumer group is joined, nothing is committed to Kafka, and
// a reader is told where to read from each time: when that is not where it stands, it goes there.

#include <librdkafka/rdkafka.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define SAY 400
#define MOST_RECORDS 1000
#define MOST_BYTES (4 << 20)
#define PATIENCE 10000

struct bytes {
  uint8_t *at;
  size_t len, room;
};

struct reader {
  char *route, *topic;
  rd_kafka_t *k;
  int parts;
  int64_t asked;     // when the partitions were last counted
  int64_t *next;     // where each stands; -2 when it has to be sent somewhere
  char *caught;      // whether its end was met since it was sent anywhere
  struct reader *more;
};

struct client {
  uint8_t *conf;
  size_t conf_len;
  char brokers[200];
  rd_kafka_t *writer;
  struct reader *readers;
  char said[SAY];    // the last thing that went wrong, for when nothing answers
  int64_t said_at;
  struct client *more;
};

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static struct client *clients;

static int64_t now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

static int64_t wrong(char *err, size_t n, int64_t code, const char *say) {
  snprintf(err, n, "%s", say);
  return code;
}

static char *copy(const uint8_t *s, size_t n) {
  char *out = malloc(n + 1);
  if (!out) abort();
  if (n) memcpy(out, s, n);
  out[n] = 0;
  return out;
}

static int add(struct bytes *b, const void *from, size_t n) {
  if (b->len + n > b->room) {
    size_t room = (b->len + n) * 2 + 1024;
    uint8_t *at = realloc(b->at, room);
    if (!at) return 0;
    b->at = at;
    b->room = room;
  }
  if (n) memcpy(b->at + b->len, from, n);
  b->len += n;
  return 1;
}

static int add_number(struct bytes *b, uint64_t v, int size) {
  uint8_t out[8];
  for (int i = 0; i < size; i++) out[i] = (uint8_t)(v >> (8 * (size - 1 - i)));
  return add(b, out, (size_t)size);
}

static int add_piece(struct bytes *b, const void *from, size_t n) { return add_number(b, n, 4) && add(b, from, n); }

// What librdkafka says of its connections comes from threads of its own, so it is kept until someone has reason to ask.
static void heard(const rd_kafka_t *k, int level, const char *what, const char *say) {
  struct client *c = rd_kafka_opaque(k);
  if (level > 4 || !c) return;
  (void)what;
  // `[thrd:name]: client#producer-1: host:9092/bootstrap: why` is said from the host on: the rest is of its insides.
  const char *at = !strncmp(say, "[thrd:", 6) ? strstr(say, "]: ") : NULL;
  if (at) say = at + 3;
  const char *own = rd_kafka_name(k);
  if (!strncmp(say, own, strlen(own)) && !strncmp(say + strlen(own), ": ", 2)) say += strlen(own) + 2;
  pthread_mutex_lock(&lock);
  snprintf(c->said, sizeof c->said, "%s", say);
  c->said_at = now();
  pthread_mutex_unlock(&lock);
}

struct sent {
  int done;
  rd_kafka_resp_err_t err;
};

static void delivered(rd_kafka_t *k, const rd_kafka_message_t *m, void *of) {
  struct sent *s = m->_private;
  (void)k;
  (void)of;
  s->err = m->err;
  __atomic_store_n(&s->done, 1, __ATOMIC_RELEASE);
}

// `conf` is names and values, each ended by a zero byte.
static rd_kafka_t *connected(struct client *c, rd_kafka_type_t type, char *err, size_t n) {
  static const char *both[] = {"client.id", "bloodscript", "log.connection.close", "false", NULL};
  static const char *writing[] = {"acks", "all", "linger.ms", "0", "partitioner", "murmur2_random", "message.timeout.ms", "10000", NULL};
  // A `group.id` is asked for by any reader of this kind, and no group is ever joined.
  static const char *reading[] = {"group.id", "bloodscript", "fetch.wait.max.ms", "100", "queued.max.messages.kbytes", "16384", NULL};
  // What the way of reading here depends on, whatever else was asked for.
  static const char *always[] = {"enable.auto.commit", "false", "enable.auto.offset.store", "false", "auto.offset.reset", "error",
                                 "enable.partition.eof", "true", "isolation.level", "read_committed", NULL};
  rd_kafka_conf_t *conf = rd_kafka_conf_new();
  const char **own = type == RD_KAFKA_PRODUCER ? writing : reading;
  for (int i = 0; both[i]; i += 2) rd_kafka_conf_set(conf, both[i], both[i + 1], NULL, 0);
  for (int i = 0; own[i]; i += 2) rd_kafka_conf_set(conf, own[i], own[i + 1], NULL, 0);
  for (size_t at = 0; at < c->conf_len;) {
    const char *name = (const char *)c->conf + at;
    const char *value = name + strlen(name) + 1;
    at += strlen(name) + strlen(value) + 2;
    if (rd_kafka_conf_set(conf, name, value, err, n) != RD_KAFKA_CONF_OK) {
      rd_kafka_conf_destroy(conf);
      return NULL;
    }
  }
  if (type == RD_KAFKA_CONSUMER)
    for (int i = 0; always[i]; i += 2) rd_kafka_conf_set(conf, always[i], always[i + 1], NULL, 0);
  else
    rd_kafka_conf_set_dr_msg_cb(conf, delivered);
  rd_kafka_conf_set_log_cb(conf, heard);
  rd_kafka_conf_set_opaque(conf, c);
  rd_kafka_t *k = rd_kafka_new(type, conf, err, n);
  if (!k) rd_kafka_conf_destroy(conf);
  if (k && type == RD_KAFKA_CONSUMER) rd_kafka_poll_set_consumer(k);
  return k;
}

static struct client *client_of(const uint8_t *conf, size_t n) {
  pthread_mutex_lock(&lock);
  struct client *c = clients;
  while (c && (c->conf_len != n || memcmp(c->conf, conf, n))) c = c->more;
  if (!c) {
    c = calloc(1, sizeof *c);
    if (!c) abort();
    // One zero more than was given, so what is read of it ends whatever it holds.
    c->conf = (uint8_t *)copy(conf, n);
    c->conf_len = n;
    for (size_t at = 0; at < n;) {
      const char *name = (const char *)c->conf + at;
      size_t len = strlen(name) + 1;
      if (at + len >= n) {
        c->conf_len = at;
        break;
      }
      const char *value = name + len;
      if (!strcmp(name, "bootstrap.servers") || !strcmp(name, "metadata.broker.list")) snprintf(c->brokers, sizeof c->brokers, "%s", value);
      at += len + strlen(value) + 1;
    }
    c->more = clients;
    clients = c;
  }
  pthread_mutex_unlock(&lock);
  return c;
}

static int64_t silent(struct client *c, int64_t since, char *err, size_t n) {
  pthread_mutex_lock(&lock);
  if (c->said_at >= since && c->said[0])
    snprintf(err, n, "%s does not answer: %s", c->brokers, c->said);
  else
    snprintf(err, n, "%s does not answer", c->brokers);
  pthread_mutex_unlock(&lock);
  return -1;
}

static int no_answer(rd_kafka_resp_err_t e) {
  return e == RD_KAFKA_RESP_ERR__TRANSPORT || e == RD_KAFKA_RESP_ERR__TIMED_OUT || e == RD_KAFKA_RESP_ERR__ALL_BROKERS_DOWN ||
         e == RD_KAFKA_RESP_ERR__MSG_TIMED_OUT || e == RD_KAFKA_RESP_ERR__RESOLVE || e == RD_KAFKA_RESP_ERR__SSL ||
         e == RD_KAFKA_RESP_ERR__AUTHENTICATION;
}

static int64_t trouble(const char *topic, rd_kafka_resp_err_t e, char *err, size_t n) {
  // Saying these again changes nothing.
  int never = e == RD_KAFKA_RESP_ERR_MSG_SIZE_TOO_LARGE || e == RD_KAFKA_RESP_ERR_INVALID_MSG_SIZE || e == RD_KAFKA_RESP_ERR_TOPIC_EXCEPTION ||
              e == RD_KAFKA_RESP_ERR_INVALID_RECORD || e == RD_KAFKA_RESP_ERR__INVALID_ARG;
  snprintf(err, n, "Kafka topic %s: %s", topic, rd_kafka_err2str(e));
  return never ? -2 : -1;
}

// How many partitions the topic has. Asked again each minute, as a topic may be given more.
static int64_t count_parts(struct client *c, struct reader *r, char *err, size_t n) {
  int64_t from = now();
  if (r->parts && from - r->asked < 60000) return r->parts;
  rd_kafka_topic_t *t = rd_kafka_topic_new(r->k, r->topic, NULL);
  if (!t) return trouble(r->topic, rd_kafka_last_error(), err, n);
  const struct rd_kafka_metadata *got = NULL;
  rd_kafka_resp_err_t e;
  for (;;) {
    e = rd_kafka_metadata(r->k, 0, t, &got, 1000);
    int64_t took = now() - from;
    if (!e || !no_answer(e) || took > PATIENCE) break;
    // Two seconds, and it has been heard why: there is nothing to wait for.
    pthread_mutex_lock(&lock);
    int known = c->said_at >= from;
    pthread_mutex_unlock(&lock);
    if (known && took > 2000) break;
  }
  rd_kafka_topic_destroy(t);
  if (e) return no_answer(e) ? silent(c, from, err, n) : trouble(r->topic, e, err, n);
  int parts = got->topic_cnt == 1 ? got->topics[0].partition_cnt : 0;
  e = got->topic_cnt == 1 ? got->topics[0].err : RD_KAFKA_RESP_ERR_UNKNOWN_TOPIC_OR_PART;
  rd_kafka_metadata_destroy(got);
  if (e || !parts) return trouble(r->topic, e ? e : RD_KAFKA_RESP_ERR_UNKNOWN_TOPIC_OR_PART, err, n);
  if (parts != r->parts) {
    r->next = realloc(r->next, sizeof *r->next * (size_t)parts);
    r->caught = realloc(r->caught, (size_t)parts);
    if (!r->next || !r->caught) abort();
    // All are sent where they are to be: what is assigned is assigned as one.
    for (int i = 0; i < parts; i++) r->next[i] = -2;
    r->parts = parts;
  }
  r->asked = now();
  return parts;
}

int64_t bs_kafka_parts(const uint8_t *conf, size_t cn, const uint8_t *route, size_t rn, const uint8_t *topic, size_t tn, uint64_t *reader,
                       char *err, size_t en) {
  struct client *c = client_of(conf, cn);
  char *who = copy(route, rn), *what = copy(topic, tn);
  pthread_mutex_lock(&lock);
  struct reader *r = c->readers;
  while (r && (strcmp(r->route, who) || strcmp(r->topic, what))) r = r->more;
  pthread_mutex_unlock(&lock);
  if (!r) {
    rd_kafka_t *k = connected(c, RD_KAFKA_CONSUMER, err, en);
    r = k ? calloc(1, sizeof *r) : NULL;
    if (!r) {
      free(who);
      free(what);
      return -2;
    }
    r->route = who;
    r->topic = what;
    r->k = k;
    pthread_mutex_lock(&lock);
    r->more = c->readers;
    c->readers = r;
    pthread_mutex_unlock(&lock);
  } else {
    free(who);
    free(what);
  }
  *reader = (uint64_t)(uintptr_t)r;
  return count_parts(c, r, err, en);
}

static int is_reader(uint64_t of, struct client **whose) {
  int yes = 0;
  pthread_mutex_lock(&lock);
  for (struct client *c = clients; c && !yes; c = c->more)
    for (struct reader *r = c->readers; r && !yes; r = r->more)
      if ((uint64_t)(uintptr_t)r == of) {
        *whose = c;
        yes = 1;
      }
  pthread_mutex_unlock(&lock);
  return yes;
}

static int add_record(struct bytes *b, const rd_kafka_message_t *m) {
  int ok = add_number(b, (uint64_t)m->partition, 4) && add_number(b, (uint64_t)m->offset, 8) && add_piece(b, m->key, m->key_len) &&
           add_piece(b, m->payload, m->len);
  rd_kafka_headers_t *h = NULL;
  size_t count = rd_kafka_message_headers(m, &h) ? 0 : rd_kafka_header_cnt(h);
  ok = ok && add_number(b, count, 4);
  for (size_t i = 0; i < count && ok; i++) {
    const char *name = "";
    const void *value = NULL;
    size_t len = 0;
    if (rd_kafka_header_get_all(h, i, &name, &value, &len)) len = 0;
    ok = add_piece(b, name, strlen(name)) && add_piece(b, value, len);
  }
  return ok;
}

// Reads on from `from`, one for each partition, -1 for the oldest there is. `next` is where each stands after it, and
// `gone` is 1 where `from` was no longer kept. What was read is at `out`, `len` bytes of it, for `bs_kafka_copy`.
// The answer is how many records, or below zero. One at a time for each reader.
int64_t bs_kafka_read(uint64_t of, const int64_t *from, size_t parts, int64_t *next, size_t nn, int64_t *gone, size_t gn, uint64_t *out,
                      uint64_t *len, char *err, size_t en) {
  struct client *c = NULL;
  *out = 0;
  *len = 0;
  if (!is_reader(of, &c)) return wrong(err, en, -2, "this is no reader of Kafka");
  struct reader *r = (struct reader *)(uintptr_t)of;
  if (parts != (size_t)r->parts || nn != parts || gn != parts) return wrong(err, en, -2, "a reader of Kafka was given the wrong partitions");

  int moved = 0;
  for (size_t i = 0; i < parts; i++) moved |= r->next[i] != from[i];
  if (moved) {
    rd_kafka_topic_partition_list_t *l = rd_kafka_topic_partition_list_new((int)parts);
    for (size_t i = 0; i < parts; i++)
      rd_kafka_topic_partition_list_add(l, r->topic, (int32_t)i)->offset = from[i] < 0 ? RD_KAFKA_OFFSET_BEGINNING : from[i];
    rd_kafka_resp_err_t e = rd_kafka_assign(r->k, l);
    rd_kafka_topic_partition_list_destroy(l);
    if (e) return trouble(r->topic, e, err, en);
    memset(r->caught, 0, parts);
  }
  for (size_t i = 0; i < parts; i++) {
    r->next[i] = next[i] = from[i];
    gone[i] = 0;
  }

  struct bytes got = {0};
  int64_t count = 0, began = now(), bad = 0;
  while (count < MOST_RECORDS && got.len < MOST_BYTES && !bad) {
    // The first time, until the end of each partition has been met. After that, only what has already come.
    int whole = 1;
    for (size_t i = 0; i < parts; i++) whole &= r->caught[i];
    rd_kafka_message_t *m = rd_kafka_consumer_poll(r->k, whole ? 0 : 100);
    if (!m) {
      if (whole || (count && now() - began > 1000)) break;
      if (now() - began > PATIENCE) bad = silent(c, began, err, en);
      continue;
    }
    size_t p = m->partition >= 0 ? (size_t)m->partition : parts;
    if (!m->err && p < parts) {
      if (!add_record(&got, m)) bad = wrong(err, en, -1, "there is no memory for what Kafka has");
      r->next[p] = next[p] = m->offset + 1;
      count++;
    } else if (m->err == RD_KAFKA_RESP_ERR__PARTITION_EOF && p < parts) {
      // Past what was rolled back too, of which nothing else is said.
      if (m->offset > r->next[p]) r->next[p] = next[p] = m->offset;
      r->caught[p] = 1;
    } else if ((m->err == RD_KAFKA_RESP_ERR__AUTO_OFFSET_RESET || m->err == RD_KAFKA_RESP_ERR_OFFSET_OUT_OF_RANGE) && p < parts) {
      int64_t low = 0, high = 0;
      rd_kafka_resp_err_t e = rd_kafka_query_watermark_offsets(r->k, r->topic, (int32_t)p, &low, &high, PATIENCE);
      if (e) {
        bad = no_answer(e) ? silent(c, began, err, en) : trouble(r->topic, e, err, en);
      } else {
        next[p] = low;
        gone[p] = 1;
        r->caught[p] = 1;
      }
      // Wherever it is told to go next, it does not stand there.
      r->next[p] = -2;
    } else if (no_answer(m->err)) {
      // It tries again by itself. It is over when nothing has come for as long as anyone would wait.
      if (now() - began > 2000) bad = silent(c, began, err, en);
    } else if (m->err && m->err != RD_KAFKA_RESP_ERR_GROUP_AUTHORIZATION_FAILED) {
      // Not being let into the group is nothing to a reader that joins none.
      bad = trouble(r->topic, m->err, err, en);
    }
    rd_kafka_message_destroy(m);
  }
  if (bad) {
    free(got.at);
    // What was read and is not handed over is read again.
    for (size_t i = 0; i < parts; i++) r->next[i] = -2;
    return bad;
  }
  if (!got.len) free(got.at);
  *out = got.len ? (uint64_t)(uintptr_t)got.at : 0;
  *len = got.len;
  return count;
}

// Hands over what was read, once.
void bs_kafka_copy(uint64_t from, uint8_t *to, size_t n) {
  uint8_t *at = (uint8_t *)(uintptr_t)from;
  if (at && n) memcpy(to, at, n);
  free(at);
}

// Writes one message, and waits until every replica in step has it. `headers` are names and values, each after its
// length in four bytes. 0, or -1 when it may be tried again, or -2 when that would change nothing.
int64_t bs_kafka_send(const uint8_t *conf, size_t cn, const uint8_t *topic, size_t tn, const uint8_t *key, size_t kn, const uint8_t *body,
                      size_t bn, const uint8_t *headers, size_t hn, char *err, size_t en) {
  struct client *c = client_of(conf, cn);
  pthread_mutex_lock(&lock);
  rd_kafka_t *k = c->writer;
  pthread_mutex_unlock(&lock);
  if (!k) {
    k = connected(c, RD_KAFKA_PRODUCER, err, en);
    if (!k) return -2;
    pthread_mutex_lock(&lock);
    rd_kafka_t *had = c->writer;
    if (!had) c->writer = k;
    pthread_mutex_unlock(&lock);
    if (had) {
      rd_kafka_destroy(k);
      k = had;
    }
  }
  char *t = copy(topic, tn);
  rd_kafka_headers_t *h = rd_kafka_headers_new(8);
  const uint8_t *piece[2];
  size_t size[2];
  for (size_t at = 0, i = 0; at + 4 <= hn; i++) {
    size_t n = (size_t)headers[at] << 24 | (size_t)headers[at + 1] << 16 | (size_t)headers[at + 2] << 8 | headers[at + 3];
    if (n > hn - at - 4) break;
    piece[i % 2] = headers + at + 4;
    size[i % 2] = n;
    at += 4 + n;
    if (i % 2) rd_kafka_header_add(h, (const char *)piece[0], (ssize_t)size[0], piece[1], (ssize_t)size[1]);
  }
  int64_t began = now(), out = 0;
  struct sent s = {0};
  rd_kafka_resp_err_t e = rd_kafka_producev(k, RD_KAFKA_V_TOPIC(t), RD_KAFKA_V_KEY((void *)key, kn), RD_KAFKA_V_VALUE((void *)body, bn),
                                            RD_KAFKA_V_HEADERS(h), RD_KAFKA_V_OPAQUE(&s), RD_KAFKA_V_MSGFLAGS(RD_KAFKA_MSG_F_COPY), RD_KAFKA_V_END);
  if (e) {
    rd_kafka_headers_destroy(h);
  } else {
    // `s` is on this stack, so nothing leaves before it has been told of.
    int over = 0;
    while (!__atomic_load_n(&s.done, __ATOMIC_ACQUIRE)) {
      rd_kafka_poll(k, 50);
      if (!over && now() - began > 60000) {
        rd_kafka_purge(k, RD_KAFKA_PURGE_F_QUEUE | RD_KAFKA_PURGE_F_INFLIGHT);
        over = 1;
      }
    }
    e = s.err;
  }
  if (e) out = no_answer(e) ? silent(c, began, err, en) : trouble(t, e, err, en);
  free(t);
  return out;
}
