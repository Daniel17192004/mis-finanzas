import type { ComponentType, SVGProps } from 'react'
import { CardIcon, GearIcon, HomeIcon, ListIcon, PlanIcon } from './icons'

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
    <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/85 backdrop-blur-xl">
      <ul className="mx-auto grid max-w-lg grid-cols-5 pb-safe">
        {TABS.map(({ id, label, Icon }) => {
          const active = id === tab
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex w-full flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-bold transition ${active ? 'text-accent' : 'text-faint'}`}
              >
                <span className={`absolute top-0 h-[3px] w-8 rounded-b-full transition ${active ? 'bg-accent' : 'bg-transparent'}`} aria-hidden />
                <Icon width={25} height={25} strokeWidth={active ? 2.2 : 1.8} />
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
