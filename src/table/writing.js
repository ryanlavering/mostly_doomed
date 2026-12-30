/* MD-214 (owner, 2026-12-30): what a look at a thing in the room turns up stands on what it was written on: an open book, a scroll (letters, notes, lists, maps), or else a plaque. Pure: read from the public words alone. */
const CARVED = /\b(carved|carvings?|scratched|burnt into|cut into|stitched|engraved|chiselled|tally marks|name tag|plaque)\b/i;
const BOOK = /\b(books?|diary|diaries|journal|ledgers?|tomes?|volumes?|logbook|bookcase|bookshelf|well-read|bible|album)\b/i;
const SCROLL = /\b(scrolls?|(?<!small )letters?|(?<!one )notes?|(?<!to )lists?|maps?|sketch|parchments?|papers?|(?<!four-)posters?|charts?|contracts?|deeds?|receipts?|will and testament|reminder|page|invitation|warrant|pamphlet|telegram|postcard|a card|writing desk)\b/i;
const on = s => CARVED.test(s) ? 'plaque' : BOOK.test(s) && !/\baccount books\b/i.test(s) ? 'book' : SCROLL.test(s) ? 'scroll' : '';
export const WRITTEN = ['plaque', 'book', 'scroll'];
/** 'book', 'scroll' or 'plaque' for a thing called `name` and the words `text` that are shown. The name decides first: a torn page that speaks of books is still a page. */
export const writtenOn = (name, text) => { const n = String(name || ''); return (/\b(page|order|bill|menu|card|seating plan|tide table)\b/i.test(n) ? 'scroll' : on(n)) || on(String(text || '')) || 'plaque'; };
