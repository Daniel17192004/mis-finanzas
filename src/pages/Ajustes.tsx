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
import { MailIcon } from '../components/icons'
import { checkForUpdate } from '../pwa/update'
import { Button, Card, PageHeader, SectionTitle, Segmented } from '../components/ui'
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

export function Ajustes({ settings }: { settings: Settings }) {
  const [gmail, setGmail] = useState(false)
  return (
    <div className="page">
      <PageHeader title="Ajustes" subtitle="Cuenta, seguridad y preferencias" />

      <AccountCard />

      <SecurityCard label={settings.profile?.name ?? ''} />

      <Card>
        <SectionTitle subtitle="Lee los avisos de tu banco (compras, transferencias, rol de pagos y ahorro) y te propone los movimientos para que los revises.">Importar de Gmail</SectionTitle>
        <Button variant="secondary" className="w-full" onClick={() => setGmail(true)}>
          <MailIcon width={18} height={18} /> Revisar mis correos del banco
        </Button>
      </Card>

      {gmail && (
        <Sheet title="Importar de Gmail" onClose={() => setGmail(false)}>
          <GmailImport settings={settings} onDone={() => setGmail(false)} />
        </Sheet>
      )}

      <Card>
        <SectionTitle>Apariencia</SectionTitle>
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

      <Card>
        <SectionTitle subtitle="Si cambió tu sueldo, tus deudas o tu meta, vuelve a responder para actualizar tu plan.">Asesor financiero</SectionTitle>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() => {
            if (window.confirm('¿Responder el cuestionario de nuevo? Tus gastos y deudas se conservan.')) updateSettings(db, { profile: undefined }).catch(toastError)
          }}
        >
          Responder el cuestionario de nuevo
        </Button>
      </Card>

      <Card>
        <SectionTitle subtitle="La app se actualiza sola al abrirla. Si quieres ver ya lo último, toca aquí.">Actualizar la app</SectionTitle>
        <Button
          variant="secondary"
          className="w-full"
          onClick={async () => {
            showToast('Buscando actualización…')
            if (!(await checkForUpdate())) showToast('Sin internet: inténtalo cuando tengas conexión')
          }}
        >
          Actualizar ahora
        </Button>
      </Card>

      <Card>
        <SectionTitle>Respaldo y exportar</SectionTitle>
        <BackupSection />
      </Card>

      <p className="text-center text-xs">
        <a href="./privacidad.html" target="_blank" rel="noopener" className="font-semibold text-accent">
          Privacidad y términos de uso
        </a>
      </p>

      <p className="px-2 pb-4 text-center text-xs text-faint">
        Olivo · {cloudEnabled ? 'Tus datos se guardan en tu cuenta y funcionan sin internet.' : 'Sin cuentas ni servidores: nada sale de tu teléfono.'}
      </p>
    </div>
  )
}
