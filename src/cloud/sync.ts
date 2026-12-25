import { hash } from '../slot.ts'
import { isSyncKey, mergeSave } from './merge.ts'

export interface RemoteSave { value: string; updatedAt: number }
export interface Backend {
  pull(uid: string): Promise<Record<string, RemoteSave>>
  push(uid: string, key: string, value: string, updatedAt: number): Promise<void>
}

const ACTIVE = 'fag.cloud.active'
const metaKey = (uid: string) => `fag.cloud.meta.${uid}`
const hashesKey = (uid: string) => `fag.cloud.hashes.${uid}`
export const lastSyncKey = (uid: string) => `fag.cloud.lastSync.${uid}`
const stashKey = (mode: string) => `fag.cloud.stash.${mode}`

let uid = ''
let backend: Backend | null = null
let meta: Record<string, number> = {}
let hashes: Record<string, string> = {}
let timer = 0
let scanTimer = 0
let lastPull = 0
let listening = false

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

const persist = () => {
  if (!uid) return
  localStorage.setItem(metaKey(uid), JSON.stringify(meta))
  localStorage.setItem(hashesKey(uid), JSON.stringify(hashes))
}

/** Every backed-up save currently on this device. */
export function snapshot(): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && isSyncKey(key)) out[key] = localStorage.getItem(key) ?? ''
  }
  return out
}

function clearSyncKeys() {
  for (const key of Object.keys(snapshot())) localStorage.removeItem(key)
}

/** Stash the current saves under `mode`, then load that mode's stashed saves. */
export function enterMode(mode: string): boolean {
  const active = localStorage.getItem(ACTIVE)
  if (active === mode) return false
  if (active === null && mode !== 'guest') {
    // First sign-in on this device: keep the guest saves to merge with the cloud,
    // and keep a copy so signing out restores them.
    localStorage.setItem(stashKey('guest'), JSON.stringify(snapshot()))
    localStorage.setItem(ACTIVE, mode)
    return true
  }
  localStorage.setItem(stashKey(active ?? 'guest'), JSON.stringify(snapshot()))
  clearSyncKeys()
  for (const [key, value] of Object.entries(readJson<Record<string, string>>(stashKey(mode), {}))) {
    if (isSyncKey(key)) localStorage.setItem(key, value)
  }
  localStorage.setItem(ACTIVE, mode)
  return true
}

export const activeMode = () => localStorage.getItem(ACTIVE) ?? 'guest'
export const signedInUid = () => uid

async function pushOne(key: string, value: string, at: number): Promise<boolean> {
  if (!backend || !uid) return false
  let timer = 0
  try {
    await Promise.race([
      backend.push(uid, key, value, at),
      new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error('offline')), 6000) }),
    ])
    window.clearTimeout(timer)
    return true
  } catch {
    window.clearTimeout(timer)
    delete hashes[key]
    return false
  }
}

/** Send any saves that changed since the last backup. */
export async function scanPush(): Promise<void> {
  if (!backend || !uid) return
  const now = Date.now()
  const jobs: Promise<boolean>[] = []
  for (const [key, value] of Object.entries(snapshot())) {
    const sum = String(hash(value))
    if (hashes[key] === sum) continue
    meta[key] = now
    hashes[key] = sum
    jobs.push(pushOne(key, value, now))
  }
  if (jobs.length) {
    const sent = await Promise.all(jobs)
    persist()
    if (uid && sent.every(Boolean)) localStorage.setItem(lastSyncKey(uid), String(Date.now()))
  }
}

/** Called whenever a save is written, so the backup follows a moment later. */
export function notifyStorageChanged() {
  if (!uid) return
  window.clearTimeout(scanTimer)
  scanTimer = window.setTimeout(() => { void scanPush() }, 800)
}

/** Pull the backup and combine it with this device. Returns true if local saves changed. */
export async function pullMerge(): Promise<boolean> {
  if (!backend || !uid) return false
  lastPull = Date.now()
  const id = uid
  const remote = await backend.pull(id).catch(() => null)
  // The player may have signed out while the backup was downloading.
  if (!remote || uid !== id) return false
  const local = snapshot()
  let changed = false
  const dirty: string[] = []
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const entry = remote[key]
    const merged = mergeSave(key, local[key] ?? null, entry?.value ?? null, meta[key] || 0, entry?.updatedAt || 0)
    if (merged === null) {
      if (key in local) {
        localStorage.removeItem(key)
        changed = true
      }
      continue
    }
    if (merged !== (local[key] ?? null)) {
      localStorage.setItem(key, merged)
      changed = true
    }
    hashes[key] = String(hash(merged))
    if (!entry || merged !== entry.value) {
      meta[key] = Date.now()
      dirty.push(key)
    } else {
      meta[key] = entry.updatedAt
    }
  }
  persist()
  let sent = true
  for (const key of dirty) {
    const value = localStorage.getItem(key)
    if (value !== null && !await pushOne(key, value, meta[key]!)) sent = false
  }
  persist()
  if (uid && sent) localStorage.setItem(lastSyncKey(uid), String(Date.now()))
  return changed
}

const onVisible = () => {
  if (document.visibilityState !== 'visible') return
  void scanPush()
  if (Date.now() - lastPull > 60000) void pullMerge()
}
const onOnline = () => { void scanPush(); void pullMerge() }

function listen() {
  if (listening) return
  listening = true
  timer = window.setInterval(() => { void scanPush() }, 30000)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  window.addEventListener('online', onOnline)
}

/** Start backing up one account. The first sign-in merges with what is already here. */
export async function beginSync(id: string, be: Backend): Promise<boolean> {
  uid = id
  backend = be
  const switched = enterMode(id)
  meta = readJson(metaKey(id), {})
  hashes = readJson(hashesKey(id), {})
  listen()
  return await pullMerge() || switched
}

export function stopSync() {
  window.clearInterval(timer)
  window.clearTimeout(scanTimer)
  timer = 0
  listening = false
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('focus', onVisible)
  window.removeEventListener('online', onOnline)
  persist()
  uid = ''
  backend = null
  meta = {}
  hashes = {}
}
