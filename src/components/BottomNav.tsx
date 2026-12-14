import type { ComponentType, SVGProps } from 'react'
import { CardIcon, GearIcon, HomeIcon, ListIcon, LogoMark, PlanIcon, PlusIcon } from './icons'

export type Tab = 'inicio' | 'gastos' | 'deudas' | 'plan' | 'ajustes'

const TABS: { id: Tab; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'inicio', label: 'Inicio', Icon: HomeIcon },
  { id: 'gastos', label: 'Gastos', Icon: ListIcon },
  { id: 'deudas', label: 'Deudas', Icon: CardIcon },
  { id: 'plan', label: 'Plan', Icon: PlanIcon },
  { id: 'ajustes', label: 'Ajustes', Icon: GearIcon },
]

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-30 border-t lg:hidden border-line/70 bg-surface/80 backdrop-blur-2xl backdrop-saturate-150">
      <ul className="mx-auto grid max-w-lg grid-cols-5 pb-safe">
        {TABS.map(({ id, label, Icon }) => {
          const active = id === tab
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full flex-col items-center gap-0.5 pt-1.5 pb-1 text-[10px] font-semibold tracking-wide transition ${active ? 'text-accent' : 'text-faint'}`}
              >
                <span className={`absolute top-1 h-7 w-12 rounded-full transition ${active ? 'bg-accent-soft' : 'bg-transparent'}`} aria-hidden />
                <Icon width={21} height={21} strokeWidth={active ? 2.1 : 1.7} className="relative mt-[5px] mb-[3px]" />
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** Menú lateral para pantallas grandes (computadora / iPad horizontal). */
export function SideNav({ tab, onChange, onAdd }: { tab: Tab; onChange: (t: Tab) => void; onAdd: () => void }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface/70 px-4 py-6 backdrop-blur-xl lg:flex">
      <div className="mb-8 flex items-center gap-3 px-2">
        <LogoMark width={36} height={36} className="rounded-xl" />
        <span className="text-lg font-extrabold tracking-tight">Olivo</span>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mb-6 flex items-center justify-center gap-2 rounded-2xl bg-accent px-4 py-3 font-bold text-white shadow-lg shadow-[#56652a]/25 transition hover:bg-accent-strong active:scale-[0.98] dark:text-bg"
      >
        <PlusIcon width={20} height={20} /> Registrar gasto
      </button>
      <nav aria-label="Secciones">
        <ul className="space-y-1">
          {TABS.map(({ id, label, Icon }) => {
            const active = id === tab
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onChange(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition ${
                    active ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-subtle'
                  }`}
                >
                  <Icon width={21} height={21} strokeWidth={active ? 2.2 : 1.8} />
                  {label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}
