import { describe, expect, it } from 'vitest'
import { detectInstallContext } from './install'

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
describe('instalar en el inicio', () => {
  it('detecta Safari de iPhone', () => expect(detectInstallContext(SAFARI, false)).toBe('ios-safari'))
  it('ya instalada', () => expect(detectInstallContext(SAFARI, true)).toBe('instalada'))
  it('Chrome o Instagram en iPhone', () => {
    expect(detectInstallContext(SAFARI.replace('Version/18.5', 'CriOS/130.0'), false)).toBe('ios-otro')
    expect(detectInstallContext(SAFARI + ' Instagram 300.0', false)).toBe('ios-otro')
  })
  it('iPad que se presenta como Mac', () => {
    expect(detectInstallContext('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15', false, 5)).toBe('ios-safari')
  })
  it('Android y computadora', () => {
    expect(detectInstallContext('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0 Mobile Safari/537.36', false)).toBe('android')
    expect(detectInstallContext('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', false)).toBe('pc-chrome')
  })
  it('navegadores de computadora', () => {
    expect(detectInstallContext('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0', false)).toBe('pc-edge')
    expect(detectInstallContext('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', false, 0)).toBe('mac-safari')
    expect(detectInstallContext('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', false)).toBe('pc-otro')
    expect(detectInstallContext('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', false)).toBe('pc-chrome')
  })
})
