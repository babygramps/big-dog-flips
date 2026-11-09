import { appPath } from '../../lib/appPath.js'
import { useEffect, useId, useRef, useState } from 'react'
import SideRoster from '../../components/SideRoster.jsx'
import SongArtwork from '../../components/SongArtwork.jsx'
import SongLinks from '../../components/SongLinks.jsx'
import { groupLabel } from '../../lib/groups.js'
import { saveSongSubmission } from '../../lib/mutations.js'
import { SONG_SERVICES, songLinkError } from '../../lib/songLinks.js'
import { applySongLookup } from '../../lib/submissionForm.js'

function songFormValues(song) {
  return {
    artist: song?.artist || '',
    title: song?.title || '',
    album: song?.album || '',
    link: song?.link || '',
    ...Object.fromEntries(SONG_SERVICES.map(({ field }) => [field, song?.[field] || ''])),
    submitter_note: song?.submitter_note || '',
    artwork_url: song?.artwork_url || '',
  }
}

// Artwork is a nice extra; a failed lookup never blocks the submission.
async function findArtwork({ artist, title, album }) {
  try {
    const response = await fetch(appPath('/api/song-artwork'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ artist, title, album }),
    })
    if (!response.ok) return ''
    const result = await response.json()
    return typeof result.artwork_url === 'string' ? result.artwork_url : ''
  } catch {
    return ''
  }
}

export default function SubmissionView({ round, player, songs, activePlayers, sides, mySide, onChanged, saveSubmission = saveSongSubmission, allowEditing = true, hideRoster = false, afterSubmission = null }) {
  const lookupInputId = useId()
  const mySong = songs.find(song => song.player_id === player.id)
  const [form, setForm] = useState(() => songFormValues(mySong))
  const [savedSong, setSavedSong] = useState(() => mySong ? songFormValues(mySong) : null)
  const [editing, setEditing] = useState(() => !mySong)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [lookupUrl, setLookupUrl] = useState('')
  const [lookup, setLookup] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  const lookupRequest = useRef(0)

  async function findSong(event) {
    event.preventDefault()
    const requestId = ++lookupRequest.current
    setLookingUp(true)
    setLookup(null)
    setLookupError('')
    try {
      const response = await fetch(appPath('/api/resolve-song'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: lookupUrl.trim() }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not look up that song.')
      if (requestId === lookupRequest.current) setLookup(result)
    } catch (reason) {
      if (requestId === lookupRequest.current) setLookupError(reason.message || 'Could not look up that song. Enter it manually.')
    } finally {
      if (requestId === lookupRequest.current) setLookingUp(false)
    }
  }

  function useLookup() {
    setForm(current => applySongLookup(current, lookup))
    setLookup(null)
    setLookupError('')
  }

  useEffect(() => {
    if (!mySong) return
    const nextSong = songFormValues(mySong)
    setSavedSong(nextSong)
    if (!editing) setForm(nextSong)
  }, [mySong?.id, mySong?.artist, mySong?.title, mySong?.album, mySong?.link, mySong?.spotify_url, mySong?.tidal_url, mySong?.apple_music_url, mySong?.youtube_music_url, mySong?.submitter_note, mySong?.artwork_url])

  async function handleSubmit(event) {
    event.preventDefault()
    const nextSong = {
      artist: form.artist.trim(),
      title: form.title.trim(),
      album: form.album.trim(),
      link: form.link.trim(),
      ...Object.fromEntries(SONG_SERVICES.map(({ field }) => [field, form[field].trim()])),
      submitter_note: form.submitter_note.trim(),
      artwork_url: form.artwork_url,
    }

    if (!nextSong.artist || !nextSong.title) {
      setError('Artist and title are required.')
      setSuccess('')
      return
    }

    const linkError = songLinkError(nextSong)
    if (linkError) {
      setError(linkError)
      setSuccess('')
      return
    }

    const wasEditing = Boolean(savedSong)
    setSaving(true)
    setError('')
    setSuccess('')

    let saveError
    try {
      if (!nextSong.artwork_url) nextSong.artwork_url = await findArtwork(nextSong)
      const result = await saveSubmission({
        roundId: round.id,
        playerId: player.id,
        form: nextSong,
      })
      saveError = result.error
    } catch {
      setSaving(false)
      setError('Could not save that song. Try again.')
      return
    }

    setSaving(false)
    if (saveError) {
      setError(saveError.message || 'Could not save that song. Try again.')
      return
    }

    setForm(nextSong)
    setSavedSong(nextSong)
    setSuccess(wasEditing ? 'Changes saved. Your submission is up to date.' : 'Song submitted. Your pick is saved.')
    setEditing(false)
    onChanged()
  }

  function startEditing() {
    setForm(savedSong || songFormValues(mySong))
    setError('')
    setSuccess('')
    setEditing(true)
  }

  function cancelEditing() {
    setForm(savedSong)
    setError('')
    setSuccess('')
    setEditing(false)
  }

  const submittedIds = new Set(songs.map(song => song.player_id))
  if (savedSong) submittedIds.add(player.id)
  const isSplit = sides?.isSplit && mySide !== null
  const otherSide = mySide === 0 ? 1 : 0
  const mySidePlayers = isSplit ? activePlayers.filter(row => sides.sideByPlayerId[row.id] === mySide) : activePlayers
  const otherSidePlayers = isSplit ? activePlayers.filter(row => sides.sideByPlayerId[row.id] === otherSide) : []
  const playersBySide = isSplit ? [
    { side: mySide, players: mySidePlayers },
    { side: otherSide, players: otherSidePlayers },
  ] : []

  return (
    <section className="phase-layout" style={hideRoster ? { gridTemplateColumns: '1fr' } : undefined}>
      {!hideRoster && <aside className="side-panel">
        {isSplit ? (
          <div className="voting-sides submission-voting-sides">
            {playersBySide.map(({ side, players: sidePlayers }) => {
              const submittedCount = sidePlayers.filter(row => submittedIds.has(row.id)).length
              return (
                <div className={`voting-side-roster roster-side-${side}`} key={side}>
                  <h3 className={`side-name side-${side}`}>
                    {groupLabel(side)} <span>{submittedCount}/{sidePlayers.length} songs</span>
                  </h3>
                  <SideRoster
                    players={sidePlayers}
                    submittedIds={submittedIds}
                    currentPlayerId={player.id}
                    phase="submission"
                  />
                </div>
              )
            })}
          </div>
        ) : (
          <>
            <h2>Submission roll call</h2>
            <p className="big-stat">{submittedIds.size}/{activePlayers.length}</p>
            <SideRoster
              players={activePlayers}
              submittedIds={submittedIds}
              currentPlayerId={player.id}
              phase="submission"
            />
          </>
        )}
      </aside>}

      <div className="submission-content">
      <section className={`card submission-card ${savedSong && !editing ? 'is-saved' : 'is-editing'}`}>
        {savedSong && !editing ? (
          <>
            <div className="section-heading submission-saved-heading">
              <div>
                <p className="eyebrow">Submission received</p>
                <h2>Your song is in</h2>
              </div>
              <span className="soft-tag submission-saved-tag">
                <span aria-hidden="true">✓</span> Saved
              </span>
            </div>

            {success && (
              <p className="submission-feedback is-success" role="status" aria-live="polite">
                {success}
              </p>
            )}

            <div className="submission-receipt">
              <SongArtwork
                song={savedSong}
                className="submission-artwork"
                fallback={<div className="submission-record" aria-hidden="true"><span /></div>}
              />
              <div className="submission-receipt-copy">
                <p className="eyebrow">Your pick</p>
                <h3>{savedSong.title}</h3>
                <p className="submission-receipt-meta">
                  <strong>{savedSong.artist}</strong>
                  {savedSong.album && <span> · {savedSong.album}</span>}
                </p>
                <SongLinks song={savedSong} />
              </div>
            </div>

            {savedSong.submitter_note && (
              <p className="submission-receipt-note">{savedSong.submitter_note}</p>
            )}

            <div className="submission-saved-footer">
              <p>{allowEditing ? 'You can change this until voting starts.' : 'Your late submission is saved. This link cannot be used again.'}</p>
              {allowEditing && <button type="button" className="btn btn-secondary" onClick={startEditing}>
                Edit submission
              </button>}
            </div>
          </>
        ) : (
          <>
            <div className="section-heading">
              <h2>{savedSong ? 'Edit your submission' : 'Lock in a song'}</h2>
              {savedSong && <span className="soft-tag">Editing</span>}
            </div>

            <form className="song-lookup" onSubmit={findSong}>
              <label htmlFor={lookupInputId}>Paste a song link to fill in the details</label>
              <div className="song-lookup-row">
                <input id={lookupInputId} type="url" value={lookupUrl} onChange={event => { ++lookupRequest.current; setLookingUp(false); setLookupUrl(event.target.value); setLookup(null); setLookupError('') }} placeholder="Spotify, YouTube Music, Apple Music, or TIDAL" required />
                <button type="submit" className="btn btn-secondary" disabled={lookingUp || saving}>{lookingUp ? 'Finding…' : 'Find song'}</button>
              </div>
              {lookupError && <p className="submission-feedback is-error" role="alert">{lookupError}</p>}
              {lookup && (
                <div className="song-lookup-result" role="status">
                  <p><strong>{lookup.title}</strong> · {lookup.artist}{lookup.album && ` · ${lookup.album}`}</p>
                  <p className="muted">Found {Object.keys(lookup.links).filter(key => key !== 'link').length} direct service link(s). Check the version and edit any details below.</p>
                  <button type="button" className="btn btn-secondary" onClick={useLookup}>Use this song</button>
                </div>
              )}
            </form>

            <form className="stack submission-form" onSubmit={handleSubmit} aria-busy={saving} noValidate>
              <div className="form-row">
                <label>
                  <span>Artist</span>
                  <input value={form.artist} onChange={event => setForm(f => ({ ...f, artist: event.target.value, artwork_url: '' }))} />
                </label>
                <label>
                  <span>Song title</span>
                  <input value={form.title} onChange={event => setForm(f => ({ ...f, title: event.target.value, artwork_url: '' }))} />
                </label>
              </div>
              <div className="form-row">
                <label>
                  <span>Album</span>
                  <input value={form.album} onChange={event => setForm(f => ({ ...f, album: event.target.value, artwork_url: '' }))} />
                </label>
                <label>
                  <span>Other link (optional)</span>
                  <input
                    type="url"
                    value={form.link}
                    placeholder="YouTube, Bandcamp, SoundCloud, etc."
                    onChange={event => setForm(f => ({ ...f, link: event.target.value }))}
                  />
                </label>
              </div>
              <p className="muted">Song links are optional. Paste a song’s share link to open it directly. Leave a service blank and its button will search for your artist and song title instead.</p>
              {[SONG_SERVICES.slice(0, 2), SONG_SERVICES.slice(2)].map((services, index) => (
                <div className="form-row" key={index}>
                  {services.map(({ field, label, placeholder }) => (
                    <label key={field}>
                      <span>{label}</span>
                      <input
                        type="url"
                        value={form[field]}
                        placeholder={placeholder}
                        onChange={event => setForm(f => ({ ...f, [field]: event.target.value }))}
                      />
                    </label>
                  ))}
                </div>
              ))}
              <label>
                <span>Submitter note</span>
                <textarea
                  value={form.submitter_note}
                  onChange={event => setForm(f => ({ ...f, submitter_note: event.target.value }))}
                  rows={3}
                  placeholder="Optional note"
                />
              </label>

              {error && (
                <p className="submission-feedback is-error" role="alert">
                  {error}
                </p>
              )}

              <div className="submission-form-actions">
                {savedSong && (
                  <button type="button" className="btn btn-secondary btn-lg" onClick={cancelEditing} disabled={saving}>
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn btn-primary btn-lg" disabled={saving} aria-live="polite">
                  {saving && <span className="submission-spinner" aria-hidden="true" />}
                  {saving ? savedSong ? 'Saving changes…' : 'Submitting song…' : savedSong ? 'Save changes' : 'Submit song'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
      {afterSubmission}
      </div>
    </section>
  )
}
