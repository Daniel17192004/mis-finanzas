import { useRef, useState } from 'react'
import { db, type Settings, type Theme } from '../db/schema'
import { updateSettings } from '../db/actions'
import { downloadFile, exportBackup, exportExpensesCsv, importBackup } from '../db/backup'
import { ensureMonthsUpToNow } from '../db/recurring'
import { todayISO } from '../lib/months'
import { cloudEnabled } from '../cloud/client'
import { AccountCard } from '../components/AccountCard'
import { SecurityCard } from '../components/SecurityCard'
import { GmailImport } from '../components/GmailImport'
import { Sheet } from '../components/Sheet'
import { DocIcon, DownloadIcon, MailIcon, MoonIcon, RefreshIcon, ShieldIcon, SparkIcon, UserIcon } from '../components/icons'
import { MenuGroup, MenuRow, SubPage } from '../components/nav'
import { useNav } from '../components/navContext'
import { useSession } from '../cloud/useAuth'
import { useSyncStatus } from '../cloud/useSyncStatus'
import { displayName, emailToUsername } from '../lib/account'
import { autolockOn, getLockConfig, useLockVersion } from '../security/lock'
import { checkForUpdate } from '../pwa/update'
import { consumeGmailOpenFlag } from '../cloud/gmail'
import { InstallMenuRow } from '../components/InstallGuide'
import { Button, Card, PageHeader, Segmented } from '../components/ui'
import { showToast, toastError } from '../components/toast'

// ---------------- Respaldo ----------------

function BackupSection() {
  const fileRef = useRef<HTMLInputElement>(null)
  const stamp = todayISO()

  async function exportJson() {
    try {
      const data = await exportBackup(db)
      downloadFile(`olivo-respaldo-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json')
      showToast('Respaldo descargado')
    } catch (err) {
      toastError(err)
    }
  }
  async function exportExcel() {
    try {
      showToast('Preparando tu Excel…')
      const { buildExcelFile } = await import('../export/collect')
      const bytes = await buildExcelFile(db)
      downloadFile(`olivo-reporte-${stamp}.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      showToast('Excel descargado')
    } catch (err) {
      toastError(err)
    }
  }
  async function exportCsv() {
    try {
      downloadFile(`olivo-gastos-${stamp}.csv`, await exportExpensesCsv(db), 'text/csv;charset=utf-8')
      showToast('CSV descargado')
    } catch (err) {
      toastError(err)
    }
  }
  async function onFile(file: File | undefined) {
    if (!file) return
    try {
      const text = await file.text()
      let raw: unknown
      try {
        raw = JSON.parse(text)
      } catch {
        throw new Error('El archivo no es un respaldo válido (no es JSON).')
      }
      if (!window.confirm('Esto reemplazará TODOS tus datos actuales por los del respaldo. ¿Continuar?')) return
      await importBackup(db, raw)
      await ensureMonthsUpToNow(db)
      showToast('Respaldo restaurado')
    } catch (err) {
      toastError(err)
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="space-y-2">
      <p className="mb-2 text-sm text-muted">
        {cloudEnabled
          ? 'Tus datos ya se guardan en tu cuenta. Si quieres una copia extra (por ejemplo, en iCloud Drive), descárgala aquí.'
          : 'Tus datos viven solo en este teléfono. Descarga un respaldo de vez en cuando (por ejemplo, a iCloud Drive) por si cambias de equipo o borras Safari.'}
      </p>
      <Button className="w-full" onClick={exportExcel}>
        Descargar todo en Excel
      </Button>
      <p className="px-1 pb-1 text-xs text-muted">Reporte completo con resumen, gastos, ingresos, deudas, fondo y tu plan, con fórmulas.</p>
      <Button variant="secondary" className="w-full" onClick={exportJson}>
        Descargar respaldo (JSON)
      </Button>
      <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
        Restaurar desde respaldo
      </Button>
      <Button variant="secondary" className="w-full" onClick={exportCsv}>
        Exportar gastos a CSV (Excel)
      </Button>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  )
}

// ---------------- Página ----------------

const THEME_LABEL: Record<Theme, string> = { system: 'Automático', light: 'Claro', dark: 'Oscuro' }
const SYNC_TEXT: Record<string, { text: string; dot: string }> = {
  idle: { text: 'Todo guardado en tu cuenta', dot: 'bg-accent' },
  pending: { text: 'Guardando cambios…', dot: 'bg-warn' },
  syncing: { text: 'Sincronizando…', dot: 'bg-warn' },
  offline: { text: 'Sin internet: se subirá al conectarte', dot: 'bg-faint' },
  error: { text: 'No se pudo sincronizar. Se reintentará.', dot: 'bg-danger' },
}

export function Ajustes({ settings }: { settings: Settings }) {
  const nav = useNav()
  const session = useSession()
  const sync = useSyncStatus()
  useLockVersion()
  // Al volver de dar permiso en Google, la importación se abre sola.
  const [gmail, setGmail] = useState(consumeGmailOpenFlag)

  switch (nav.sub) {
    case 'cuenta':
      return (
        <SubPage title="Tu cuenta" subtitle="Tu usuario, contraseña y sesión.">
          <AccountCard />
        </SubPage>
      )
    case 'seguridad':
      return (
        <SubPage title="Seguridad" subtitle="Protege tu información como en la app del banco.">
          <SecurityCard label={displayName(settings.profile?.name)} />
        </SubPage>
      )
    case 'apariencia':
      return (
        <SubPage title="Apariencia" subtitle="Automático sigue el modo claro u oscuro de tu teléfono.">
          <Card>
            <Segmented<Theme>
              ariaLabel="Tema"
              value={settings.theme}
              onChange={(t) => updateSettings(db, { theme: t }).catch(toastError)}
              options={[
                { value: 'system', label: 'Automático' },
                { value: 'light', label: 'Claro' },
                { value: 'dark', label: 'Oscuro' },
              ]}
            />
          </Card>
        </SubPage>
      )
    case 'respaldo':
      return (
        <SubPage title="Respaldo y exportar" subtitle="Descarga tus datos en Excel o guarda una copia extra.">
          <Card>
            <BackupSection />
          </Card>
        </SubPage>
      )
  }

  const user = displayName(session?.user.email ? emailToUsername(session.user.email) : settings.profile?.name) || 'Tú'
  const st = SYNC_TEXT[sync] ?? SYNC_TEXT.idle
  const faceId = getLockConfig() !== null
  const lockText = faceId ? 'Face ID activado' : autolockOn() ? 'Contraseña al volver a la app' : 'Sin bloqueo'

  return (
    <div className="page page-single">
      <PageHeader title="Ajustes" subtitle="Cuenta, seguridad y preferencias" />

      <button
        type="button"
        onClick={() => (cloudEnabled && session ? nav.open('cuenta') : undefined)}
        className="card flex items-center gap-3.5 rounded-[22px] bg-surface p-4 text-left transition active:bg-subtle"
      >
        <span className="hero-glow flex h-13 w-13 shrink-0 items-center justify-center rounded-[18px] text-xl font-extrabold text-hero-ink uppercase">
          {user.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-extrabold tracking-[-0.01em]">{user}</span>
          {cloudEnabled && session ? (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              <span className={`h-2 w-2 rounded-full ${st.dot}`} />
              {st.text}
            </span>
          ) : (
            <span className="mt-0.5 block text-xs text-muted">Tus datos viven en este teléfono</span>
          )}
        </span>
      </button>

      <MenuGroup title="Cuenta y seguridad">
        {cloudEnabled && session && <MenuRow icon={UserIcon} tone="ink" title="Tu cuenta" detail="Contraseña, cerrar sesión" onClick={() => nav.open('cuenta')} />}
        <MenuRow icon={ShieldIcon} tone="olive" title="Seguridad" detail={lockText} onClick={() => nav.open('seguridad')} />
      </MenuGroup>

      <MenuGroup title="Tus datos">
        <MenuRow icon={MailIcon} tone="sky" title="Importar de Gmail" detail="Compras, transferencias y rol de pagos" onClick={() => setGmail(true)} />
        <MenuRow icon={DownloadIcon} tone="gold" title="Respaldo y exportar" detail="Excel, respaldo y restaurar" onClick={() => nav.open('respaldo')} />
      </MenuGroup>

      <MenuGroup title="Preferencias">
        <MenuRow icon={MoonIcon} tone="ink" title="Apariencia" value={<span className="font-semibold text-muted">{THEME_LABEL[settings.theme]}</span>} onClick={() => nav.open('apariencia')} />
        <MenuRow
          icon={SparkIcon}
          tone="wine"
          title="Repetir el cuestionario"
          detail="Si cambió tu sueldo, tus deudas o tu meta"
          onClick={() => {
            if (window.confirm('¿Responder el cuestionario de nuevo? Tus gastos y deudas se conservan.')) updateSettings(db, { profile: undefined }).catch(toastError)
          }}
        />
      </MenuGroup>

      <MenuGroup title="Ayuda">
        <MenuRow
          icon={RefreshIcon}
          tone="olive"
          title="Actualizar la app"
          detail="Se actualiza sola; toca para ver ya lo último"
          chevron={false}
          onClick={async () => {
            showToast('Buscando actualización…')
            if (!(await checkForUpdate())) showToast('Sin internet: inténtalo cuando tengas conexión')
          }}
        />
        <InstallMenuRow />
        <MenuRow icon={DocIcon} tone="ink" title="Privacidad y términos" href="./privacidad.html" />
      </MenuGroup>

      {gmail && (
        <Sheet title="Importar de Gmail" onClose={() => setGmail(false)}>
          <GmailImport settings={settings} onDone={() => setGmail(false)} />
        </Sheet>
      )}

      <p className="px-2 pt-1 pb-4 text-center text-xs text-faint">
        Olivo · {cloudEnabled ? 'Tus datos se guardan en tu cuenta y funcionan sin internet.' : 'Sin cuentas ni servidores: nada sale de tu teléfono.'}
      </p>
    </div>
  )
}
