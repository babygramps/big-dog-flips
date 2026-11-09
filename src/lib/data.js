import { appPath } from './appPath.js'
import { getCurrentMonday, getScoredRoundIds } from './schedule.js'
import { isMissingArtworkColumn } from './songArtwork.js'
import { supabase } from './supabase.js'

const PLAYER_EMBED_FIELDS = 'id, name, avatar_url, avatar_color'
const PLAYER_FIELDS = `${PLAYER_EMBED_FIELDS}, active, created_at`
const SETTINGS_FIELDS = 'id, league_name, season_label, points_per_player, b_sides_enabled, weekly_phase_template, schedule_start_date, timezone'
const ROUND_FIELDS = 'id, theme_name, theme_description, queue_position, submitted_by_player_id, week_start_date, is_archived, created_at'
const ROUND_WITH_PLAYER = `${ROUND_FIELDS}, players(${PLAYER_EMBED_FIELDS})`
const SONG_FIELDS = 'id, round_id, player_id, artist, title, album, link, spotify_url, tidal_url, apple_music_url, youtube_music_url, artwork_url, submitter_note, created_at'
const SONG_WITH_PLAYER = `${SONG_FIELDS}, players(${PLAYER_EMBED_FIELDS})`
const SONG_WITH_PLAYER_NO_ARTWORK = SONG_WITH_PLAYER.replace('artwork_url, ', '')
const VOTE_FIELDS = 'id, round_id, song_id, voter_player_id, points, created_at, updated_at'
const COMMENT_FIELDS = 'id, round_id, song_id, player_id, body, gif_url, gif_preview_url, gif_provider, gif_id, created_at'
// Pin this to the direct author relationship. comment_likes also links comments
// and players, so an unqualified `players(...)` embed is ambiguous to PostgREST.
const COMMENT_WITH_PLAYER = `${COMMENT_FIELDS}, players!comments_player_id_fkey(${PLAYER_EMBED_FIELDS})`
const COMMENT_AWARD_FIELDS = 'id, round_id, song_id, player_id'
const COMMENT_LIKE_FIELDS = 'comment_id, player_id'
const DUPLICATE_GROUP_FIELDS = 'id, round_id, canonical_song_id, label, created_at'
const GROUP_SONG_FIELDS = 'id, group_id, song_id'
const ROUND_GROUP_FIELDS = 'id, round_id, player_id, group_index'
const PLAYLIST_FIELDS = 'id, round_id, group_index, service, url, created_at'

export const HOME_CORE_REALTIME_TABLES = ['rounds', 'players', 'round_groups']
export const HOME_ROUND_REALTIME_TABLES = ['songs', 'votes', 'comments', 'comment_likes', 'duplicate_groups', 'duplicate_group_songs', 'players', 'round_playlists']
export const HOME_REALTIME_TABLES = [...new Set([...HOME_CORE_REALTIME_TABLES, ...HOME_ROUND_REALTIME_TABLES])]
export const ROUNDS_REALTIME_TABLES = ['rounds', 'songs', 'players']
export const PLAYER_REALTIME_TABLES = ['players', 'rounds', 'songs', 'votes', 'comments', 'duplicate_groups', 'duplicate_group_songs', 'round_groups']
export const PLAYER_PROFILE_REALTIME_TABLES = [...PLAYER_REALTIME_TABLES, 'comment_likes']
export const PAST_SONGS_REALTIME_TABLES = PLAYER_PROFILE_REALTIME_TABLES
export const ADMIN_REALTIME_TABLES = ['rounds', 'songs', 'votes', 'duplicate_groups', 'duplicate_group_songs', 'players', 'round_groups']
export const ADMIN_SUMMARY_REALTIME_TABLES = ['rounds', 'players']

export function homeRoundRealtimeTables(roundId) {
  if (!roundId) return HOME_ROUND_REALTIME_TABLES
  const filter = `round_id=eq.${roundId}`
  return [
    { table: 'songs', filter },
    { table: 'votes', filter },
    { table: 'comments', filter },
    'comment_likes',
    { table: 'duplicate_groups', filter },
    'duplicate_group_songs',
    'players',
    { table: 'round_playlists', filter },
  ]
}

export function pastRoundRealtimeTables(roundId) {
  if (!roundId) return HOME_REALTIME_TABLES
  const roundFilter = `round_id=eq.${roundId}`
  return [
    { table: 'rounds', filter: `id=eq.${roundId}` },
    { table: 'songs', filter: roundFilter },
    { table: 'votes', filter: roundFilter },
    { table: 'comments', filter: roundFilter },
    'comment_likes',
    { table: 'duplicate_groups', filter: roundFilter },
    'duplicate_group_songs',
    'players',
    { table: 'round_groups', filter: roundFilter },
    { table: 'round_playlists', filter: roundFilter },
  ]
}

export const EMPTY_HOME_DATA = {
  rounds: [],
  players: [],
  songs: [],
  votes: [],
  comments: [],
  commentLikes: [],
  duplicateGroups: [],
  groupSongs: [],
  roundGroups: [],
  playlists: [],
}

export const EMPTY_HOME_CORE_DATA = {
  rounds: [],
  players: [],
  roundGroups: [],
}

export const EMPTY_HOME_ROUND_DATA = {
  songs: [],
  votes: [],
  comments: [],
  commentLikes: [],
  duplicateGroups: [],
  groupSongs: [],
  playlists: [],
}

export const EMPTY_ROUNDS_DATA = {
  players: [],
  rounds: [],
  songs: [],
}

export const EMPTY_PLAYER_DATA = {
  players: [],
  rounds: [],
  songs: [],
  votes: [],
  comments: [],
  groups: [],
  groupSongs: [],
  roundGroups: [],
}

export const EMPTY_PLAYER_PROFILE_DATA = {
  ...EMPTY_PLAYER_DATA,
  commentLikes: [],
}

export const EMPTY_PAST_SONGS_DATA = EMPTY_PLAYER_PROFILE_DATA

export const EMPTY_ADMIN_DATA = {
  rounds: [],
  songs: [],
  votes: [],
  groups: [],
  groupSongs: [],
  players: [],
  roundGroups: [],
}

function withoutJoin(rows, joinName) {
  return (rows || []).map(row => {
    const { [joinName]: _join, ...fields } = row
    return fields
  })
}

function roundScopedQuery(table, fields, roundIds, orderBy = null) {
  if (roundIds.length === 0) return Promise.resolve({ data: [] })
  const query = supabase.from(table).select(fields).in('round_id', roundIds)
  return orderBy ? query.order(orderBy) : query
}

// Until the artwork migration is applied, load songs without thumbnails
// instead of treating every round as empty.
let songArtworkColumnMissing = false
async function songsForRounds(roundIds) {
  if (!songArtworkColumnMissing) {
    const result = await roundScopedQuery('songs', SONG_WITH_PLAYER, roundIds, 'created_at')
    if (!isMissingArtworkColumn(result.error)) return result
    songArtworkColumnMissing = true
  }
  return roundScopedQuery('songs', SONG_WITH_PLAYER_NO_ARTWORK, roundIds, 'created_at')
}

function groupSongsForRounds(roundIds) {
  if (roundIds.length === 0) return Promise.resolve({ data: [] })
  return supabase
    .from('duplicate_group_songs')
    .select(`${GROUP_SONG_FIELDS}, duplicate_groups!inner(round_id)`)
    .in('duplicate_groups.round_id', roundIds)
}

function commentLikesForRounds(roundIds) {
  if (roundIds.length === 0) return Promise.resolve({ data: [] })
  return supabase
    .from('comment_likes')
    .select(`${COMMENT_LIKE_FIELDS}, comments!inner(round_id)`)
    .in('comments.round_id', roundIds)
}

export async function fetchLeagueSettings() {
  const { data, error } = await supabase
    .from('league_settings')
    .select(SETTINGS_FIELDS)
    .eq('id', 1)
    .single()

  if (error || !data) return null
  return {
    ...data,
    schedule_start_date: data.schedule_start_date || getCurrentMonday(),
  }
}

export async function fetchStoredPlayer(playerId) {
  const { data } = await supabase
    .from('players')
    .select(PLAYER_FIELDS)
    .eq('id', playerId)
    .single()

  return data || null
}

export async function fetchJoinData(knownSettings = null) {
  const [{ data: players }, { data: settings }] = await Promise.all([
    supabase.from('players').select(PLAYER_FIELDS).eq('active', true).order('name'),
    knownSettings
      ? Promise.resolve({ data: knownSettings })
      : supabase.from('league_settings').select('league_name, season_label').eq('id', 1).single(),
  ])

  return {
    players: players || [],
    settings: settings || null,
  }
}

export async function fetchPlayerByName(name) {
  const { data } = await supabase
    .from('players')
    .select(PLAYER_FIELDS)
    .ilike('name', name)
    .single()

  return data || null
}

export async function fetchHomeCoreData() {
  // The complete round-group history stays small and is needed to balance the next split.
  const [{ data: rounds }, { data: players }, { data: roundGroups }] = await Promise.all([
    supabase.from('rounds').select(ROUND_WITH_PLAYER).order('queue_position'),
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('round_groups').select(ROUND_GROUP_FIELDS),
  ])

  return {
    rounds: rounds || [],
    players: players || [],
    roundGroups: roundGroups || [],
  }
}

export async function fetchHomeRoundData(roundId) {
  if (!roundId) return EMPTY_HOME_ROUND_DATA

  const roundIds = [roundId]
  const [
    { data: songs },
    { data: votes },
    { data: comments },
    { data: commentLikes },
    { data: duplicateGroups },
    { data: groupSongs },
    { data: playlists },
  ] = await Promise.all([
    songsForRounds(roundIds),
    roundScopedQuery('votes', VOTE_FIELDS, roundIds),
    roundScopedQuery('comments', COMMENT_WITH_PLAYER, roundIds, 'created_at'),
    commentLikesForRounds(roundIds),
    roundScopedQuery('duplicate_groups', DUPLICATE_GROUP_FIELDS, roundIds),
    groupSongsForRounds(roundIds),
    roundScopedQuery('round_playlists', PLAYLIST_FIELDS, roundIds, 'created_at'),
  ])

  return {
    songs: songs || [],
    votes: votes || [],
    comments: comments || [],
    commentLikes: withoutJoin(commentLikes, 'comments'),
    duplicateGroups: duplicateGroups || [],
    groupSongs: withoutJoin(groupSongs, 'duplicate_groups'),
    playlists: playlists || [],
  }
}

export async function fetchPastRoundData(roundId) {
  const roundIds = roundId ? [roundId] : []
  const [
    { data: rounds },
    { data: players },
    { data: songs },
    { data: votes },
    { data: comments },
    { data: commentLikes },
    { data: duplicateGroups },
    { data: groupSongs },
    { data: roundGroups },
    { data: playlists },
  ] = await Promise.all([
    supabase.from('rounds').select(ROUND_WITH_PLAYER).order('queue_position'),
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    songsForRounds(roundIds),
    roundScopedQuery('votes', VOTE_FIELDS, roundIds),
    roundScopedQuery('comments', COMMENT_WITH_PLAYER, roundIds, 'created_at'),
    commentLikesForRounds(roundIds),
    roundScopedQuery('duplicate_groups', DUPLICATE_GROUP_FIELDS, roundIds),
    groupSongsForRounds(roundIds),
    roundScopedQuery('round_groups', ROUND_GROUP_FIELDS, roundIds),
    roundScopedQuery('round_playlists', PLAYLIST_FIELDS, roundIds, 'created_at'),
  ])

  return {
    rounds: rounds || [],
    players: players || [],
    songs: songs || [],
    votes: votes || [],
    comments: comments || [],
    commentLikes: withoutJoin(commentLikes, 'comments'),
    duplicateGroups: duplicateGroups || [],
    groupSongs: withoutJoin(groupSongs, 'duplicate_groups'),
    roundGroups: roundGroups || [],
    playlists: playlists || [],
  }
}

export async function fetchRoundsData() {
  const [{ data: players }, { data: rounds }, { data: songs }] = await Promise.all([
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('rounds').select(ROUND_WITH_PLAYER).order('queue_position'),
    supabase.from('songs').select('id, round_id'),
  ])

  return {
    players: players || [],
    rounds: rounds || [],
    songs: songs || [],
  }
}

async function fetchSeasonScoringData({ settings, includeCommentDetails = false, includeCommentLikes = false } = {}) {
  const [{ data: players }, { data: rounds }] = await Promise.all([
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('rounds').select(ROUND_FIELDS).order('queue_position'),
  ])
  const roundRows = rounds || []
  const roundIds = [...getScoredRoundIds(roundRows, settings)]

  const requests = [
    songsForRounds(roundIds),
    roundScopedQuery('votes', VOTE_FIELDS, roundIds),
    roundScopedQuery('comments', includeCommentDetails ? COMMENT_WITH_PLAYER : COMMENT_AWARD_FIELDS, roundIds, 'created_at'),
    roundScopedQuery('duplicate_groups', DUPLICATE_GROUP_FIELDS, roundIds),
    groupSongsForRounds(roundIds),
    roundScopedQuery('round_groups', ROUND_GROUP_FIELDS, roundIds),
  ]
  if (includeCommentLikes) requests.push(commentLikesForRounds(roundIds))

  const [songs, votes, comments, groups, groupSongs, roundGroups, commentLikes] = await Promise.all(requests)

  return {
    players: players || [],
    rounds: roundRows,
    songs: songs.data || [],
    votes: votes.data || [],
    comments: comments.data || [],
    groups: groups.data || [],
    groupSongs: withoutJoin(groupSongs.data, 'duplicate_groups'),
    roundGroups: roundGroups.data || [],
    ...(includeCommentLikes ? { commentLikes: withoutJoin(commentLikes?.data, 'comments') } : {}),
  }
}

export function fetchPlayerData(settings) {
  return fetchSeasonScoringData({ settings })
}

export function fetchPlayerProfileData(settings) {
  return fetchSeasonScoringData({ settings, includeCommentDetails: true, includeCommentLikes: true })
}

export function fetchPastSongsData(settings) {
  return fetchSeasonScoringData({ settings, includeCommentDetails: true, includeCommentLikes: true })
}

export async function fetchAdminSummaryData() {
  const [{ data: players }, { data: rounds }] = await Promise.all([
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('rounds').select(ROUND_FIELDS).order('queue_position'),
  ])

  return {
    ...EMPTY_ADMIN_DATA,
    rounds: rounds || [],
    players: players || [],
  }
}

export async function fetchAdminData(settings) {
  const [{ data: players }, { data: rounds }] = await Promise.all([
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('rounds').select(ROUND_FIELDS).order('queue_position'),
  ])
  const roundRows = rounds || []
  const roundIds = [...getScoredRoundIds(roundRows, settings)]
  const [{ data: songs }, { data: votes }, { data: groups }, { data: groupSongs }, { data: roundGroups }] = await Promise.all([
    songsForRounds(roundIds),
    roundScopedQuery('votes', VOTE_FIELDS, roundIds),
    roundScopedQuery('duplicate_groups', DUPLICATE_GROUP_FIELDS, roundIds, 'created_at'),
    groupSongsForRounds(roundIds),
    roundScopedQuery('round_groups', ROUND_GROUP_FIELDS, roundIds),
  ])

  return {
    rounds: roundRows,
    songs: songs || [],
    votes: votes || [],
    groups: groups || [],
    groupSongs: withoutJoin(groupSongs, 'duplicate_groups'),
    players: players || [],
    roundGroups: roundGroups || [],
  }
}

export async function fetchLateInviteSetup() {
  const results = await Promise.all([
    supabase.from('rounds').select(ROUND_FIELDS),
    supabase.from('players').select(PLAYER_FIELDS).order('name'),
    supabase.from('songs').select('round_id, player_id'),
    supabase.from('late_submission_invites').select('*').order('created_at', { ascending: false }),
  ])
  for (const result of results) if (result.error) throw result.error
  return Object.fromEntries(['rounds', 'players', 'songs', 'invites'].map((key, i) => [key, results[i].data]))
}

export async function fetchLateInvite(token) {
  const { data, error } = await supabase.from('late_submission_invites')
    .select('*, players(id, name, active), rounds(id, theme_name, theme_description)')
    .eq('token', token).maybeSingle()
  if (error) throw error
  if (!data) throw new Error('This invite does not exist.')
  const { data: rounds, error: roundsError } = await supabase.from('rounds').select(ROUND_FIELDS)
  if (roundsError) throw roundsError
  return { invite: data, rounds }
}

// Extra songs have their own table: vote and duplicate foreign keys cannot reference them.
export async function fetchBonusSongs(roundId) {
  const [songsResult, commentsResult, likesResult, playlistsResult] = await Promise.all([
    supabase.from('bonus_songs').select(SONG_WITH_PLAYER).eq('round_id', roundId).order('created_at'),
    supabase.from('bonus_comments').select(`${COMMENT_FIELDS}, players!bonus_comments_player_id_fkey(${PLAYER_EMBED_FIELDS})`)
      .eq('round_id', roundId).order('created_at'),
    supabase.from('bonus_comment_likes').select('comment_id, player_id, bonus_comments!inner(round_id)')
      .eq('bonus_comments.round_id', roundId),
    supabase.from('bonus_playlists').select(PLAYLIST_FIELDS).eq('round_id', roundId).order('created_at'),
  ])
  return {
    songs: songsResult.data || [], comments: commentsResult.data || [],
    commentLikes: withoutJoin(likesResult.data, 'bonus_comments'),
    playlists: playlistsResult.data || [],
    error: [songsResult, commentsResult, likesResult, playlistsResult].find(result => result.error)?.error.message || '',
  }
}

export async function fetchBonusVotes(roundId, { signal } = {}) {
  const response = await fetch(appPath('/api/bonus-votes'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roundId }), signal,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Could not load Side B votes.')
  return result.totals
}
