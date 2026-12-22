import assert from 'node:assert/strict'
import test from 'node:test'
import { searchGames } from '../src/search.ts'

const games = [
  { id: 'rampart', name: 'Rampart Rush', category: 'Strategy', description: 'Send troops and hold the wall.' },
  { id: 'hop', name: 'Cloud Hop', category: 'Casual', description: 'Hop between clouds and collect stars.' },
  { id: 'catch', name: 'Star Catch', category: 'Arcade', description: 'Catch falling stars.' },
  { id: 'words', name: 'Word Vine', category: 'Puzzle', description: 'Link letters into words.' },
]

test('search finds games by name, category and topic, best match first', () => {
  assert.deepEqual(searchGames(games, 'clo'), ['hop'])
  assert.deepEqual(searchGames(games, 'CLOUDHOP'), ['hop'])
  assert.deepEqual(searchGames(games, 'star'), ['catch', 'hop'])
  assert.deepEqual(searchGames(games, 'puzzle'), ['words'])
  assert.deepEqual(searchGames(games, 'castle defense'), ['rampart'])
})

test('search forgives a small typo and returns nothing for nonsense or blanks', () => {
  assert.deepEqual(searchGames(games, 'rampatr'), ['rampart'])
  assert.deepEqual(searchGames(games, 'clud'), ['hop'])
  assert.deepEqual(searchGames(games, 'zzzz'), [])
  assert.deepEqual(searchGames(games, '  '), [])
})
