import type { ComponentType, SVGProps } from 'react'
import { CardIcon, HomeIcon, ListIcon, PlanIcon } from './icons'

export type Tab = 'inicio' | 'gastos' | 'deudas' | 'plan'

const TABS: { id: Tab; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'inicio', label: 'Inicio', Icon: HomeIcon },
  { id: 'gastos', label: 'Gastos', Icon: ListIcon },
  { id: 'deudas', label: 'Deudas', Icon: CardIcon },
  { id: 'plan', label: 'Plan', Icon: PlanIcon },
]

export function BottomNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 backdrop-blur-lg dark:border-slate-800 dark:bg-slate-900/90"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 pb-safe">
        {TABS.map(({ id, label, Icon }) => {
          const active = id === tab
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-semibold ${
                  active ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                <Icon width={26} height={26} strokeWidth={active ? 2.3 : 1.8} />
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
