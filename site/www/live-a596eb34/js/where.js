// Where the page fetches a file from: the path it goes by, unless the page that opens the app knows better, as it does where files are
// named for what is in them and kept for good. See `where` in page.js.

export let where = path => path
export function placed(by) { where = by }
