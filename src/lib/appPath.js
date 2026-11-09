export function appBase(pathname = globalThis.location?.pathname || '/') {
  return pathname === '/game' || pathname.startsWith('/game/') ? '/game' : ''
}
export function appPath(path) {
  return appBase() + path
}
