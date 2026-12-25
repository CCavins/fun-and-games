import { initializeApp, type FirebaseApp } from 'firebase/app'
import { browserLocalPersistence, getAuth, GoogleAuthProvider, onAuthStateChanged, setPersistence, signInWithPopup, signOut, type Auth, type User } from 'firebase/auth'
import { collection, doc, getDocs, getFirestore, setDoc, type Firestore } from 'firebase/firestore'
import { isSyncKey } from './merge.ts'
import { activeMode, beginSync, enterMode, lastSyncKey, notifyStorageChanged, pullMerge, signedInUid, stopSync, type Backend } from './sync.ts'

/** The Fun & Games web app in the ccavins-apps Firebase project. */
const config = {
  apiKey: 'AIzaSyCa2jxotuj-TDSlY9z1OUfKxkiwiYKz3y0',
  authDomain: 'ccavins-apps.firebaseapp.com',
  projectId: 'ccavins-apps',
  appId: '1:711805845523:web:458f3af49e025822ff7fe6',
}

const USER_KEY = 'fag.cloud.user'
let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let ready: Promise<void> | null = null
let hooked = false

export interface AccountUser { name: string; email: string; lastSync: number }

/** Who is signed in according to the last visit, without loading Firebase. */
export function accountUser(): AccountUser | null {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as AccountUser | null
    return user?.email ? user : null
  } catch {
    return null
  }
}

function noteUser(user: User | null) {
  if (!user) {
    localStorage.removeItem(USER_KEY)
    return
  }
  const last = Number(localStorage.getItem(lastSyncKey(user.uid)) ?? 0)
  localStorage.setItem(USER_KEY, JSON.stringify({
    name: user.displayName || user.email || 'Player',
    email: user.email ?? '',
    lastSync: last,
  }))
}

function announce(signedIn: boolean, changed: boolean) {
  window.dispatchEvent(new CustomEvent('fag-account', { detail: { signedIn, changed } }))
}

/** Note every save write from now on, however the game stored it. */
function hookStorage() {
  if (hooked || typeof Storage === 'undefined') return
  hooked = true
  const set = Storage.prototype.setItem
  Storage.prototype.setItem = function (key: string, value: string) {
    set.call(this, key, value)
    if (isSyncKey(key)) notifyStorageChanged()
  }
}

const backend: Backend = {
  async pull(uid) {
    const docs = await getDocs(collection(db!, 'users', uid, 'saves'))
    return Object.fromEntries(docs.docs.map(file => {
      const data = file.data() as { value?: unknown; updatedAt?: unknown }
      return [decodeURIComponent(file.id), { value: String(data.value ?? ''), updatedAt: Number(data.updatedAt) || 0 }]
    }))
  },
  async push(uid, key, value, updatedAt) {
    await setDoc(doc(db!, 'users', uid, 'saves', encodeURIComponent(key)), { value, updatedAt, version: 1 })
  },
}

async function handle(user: User | null) {
  if (user) {
    noteUser(user)
    const changed = signedInUid() !== user.uid ? await beginSync(user.uid, backend) : await pullMerge()
    noteUser(user)
    announce(true, changed)
    return
  }
  const was = signedInUid()
  stopSync()
  noteUser(null)
  if (was || activeMode() !== 'guest') {
    enterMode('guest')
    announce(false, true)
  }
}

/** Load Firebase, restore the sign-in and sync. Safe to call more than once. */
export function initCloud(): Promise<void> {
  ready ??= (async () => {
    app = initializeApp(config)
    auth = getAuth(app)
    // Stay signed in on this device until the player signs out.
    await setPersistence(auth, browserLocalPersistence).catch(() => {})
    db = getFirestore(app, 'fun-and-games')
    hookStorage()
    // Finishes restoring the sign-in, and on phones readies Google's window.
    await auth.authStateReady()
    onAuthStateChanged(auth, user => { void handle(user) })
  })().catch(error => {
    // Let the next tap try again.
    ready = null
    throw error
  })
  return ready
}

/**
 * Sign in with Google. Call this directly from a tap, after initCloud() has
 * finished: a phone blocks the window if anything is waited for first. There is
 * no redirect fallback, because Safari drops the result of a sign-in that comes
 * back through another domain.
 */
export function signInCloud(): Promise<unknown> {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth!, provider).then(result => handle(result.user))
}

export async function signOutCloud(): Promise<void> {
  await initCloud()
  // The auth listener stashes this account's saves and restores the guest ones.
  await signOut(auth!)
  await handle(null)
}
