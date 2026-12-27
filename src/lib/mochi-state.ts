// Shared Mochi wake state for the same browser tab (room <-> bookshelf).
const MOCHI_AWAKE_KEY = 'lorasys:mochi-awake'

export const readMochiAwake = (): boolean | null => {
  try {
    const value = window.sessionStorage.getItem(MOCHI_AWAKE_KEY)
    if (value === '1') return true
    if (value === '0') return false
    return null
  } catch {
    return null
  }
}

export const writeMochiAwake = (awake: boolean) => {
  try {
    window.sessionStorage.setItem(MOCHI_AWAKE_KEY, awake ? '1' : '0')
  } catch {
    /* storage unavailable: keep the reaction local */
  }
}
