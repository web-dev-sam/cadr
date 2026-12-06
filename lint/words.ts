// The word lists in `lint/words.json`, and how names and comment text split into words.

import { readFileSync } from 'node:fs'

type WordLists = {
  banned: {
    everywhere: Record<string, string>
    names: Record<string, string>
  }
  verbs: string[]
}

const lists: WordLists = JSON.parse(
  readFileSync(new URL('words.json', import.meta.url), 'utf8'),
)

const bannedEverywhere = new Map(Object.entries(lists.banned.everywhere))
const bannedInNamesOnly = new Map(Object.entries(lists.banned.names))

export const verbs = new Set(lists.verbs)

export type BannedWord = { word: string; hint: string }

/** `userData` -> user, data; `HTMLParser` -> html, parser; `user_data2` -> user, data, 2. */
export const splitName = (name: string): string[] =>
  name
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(word => word !== '')
    .map(word => word.toLowerCase())

const splitText = (text: string): string[] =>
  text
    .split(/[^\p{L}]+/u)
    .filter(word => word !== '')
    .map(word => word.toLowerCase())

const pickBanned = (
  words: string[],
  lookups: Map<string, string>[],
): BannedWord[] =>
  [...new Set(words)].flatMap(word => {
    const hint = lookups
      .map(lookup => lookup.get(word))
      .find(found => found !== undefined)
    return hint === undefined ? [] : [{ word, hint }]
  })

export const findBannedInName = (name: string): BannedWord[] =>
  pickBanned(splitName(name), [bannedEverywhere, bannedInNamesOnly])

export const findBannedInComment = (text: string): BannedWord[] =>
  pickBanned(splitText(text), [bannedEverywhere])
