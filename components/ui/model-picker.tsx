'use client'

import { Menu } from '@base-ui/react/menu'
import { CheckReadIcon as CheckIcon } from '@solar-icons/react/linear/check-read'
import { AltArrowDownIcon as ChevronDownIcon } from '@solar-icons/react/linear/alt-arrow-down'
import { AltArrowLeftIcon as ChevronLeftIcon } from '@solar-icons/react/linear/alt-arrow-left'
import { AltArrowRightIcon as ChevronRightIcon } from '@solar-icons/react/linear/alt-arrow-right'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { BrainLogo } from '@/components/ui/brain-logo'

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/80',
        outline:
          'border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
        destructive:
          'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default:
          'h-8 gap-1.5 px-2.5 pb-0.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 pb-0.5 text-xs in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 pb-0.5 text-[0.8rem] in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 gap-1.5 px-2.5 pb-0.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        icon: 'size-8',
        'icon-xs':
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-md [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-md',
        'icon-lg': 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

type ModelProvider =
  | 'usick'
  | 'openai'
  | 'claude'
  | 'deepseek'
  | 'gemini'
  | 'qwen'
  | 'kimi'
  | 'ling'
  | 'llama'
  | 'glm'
  | 'minimax'
  | 'openrouter'
  | 'groq'
  | 'ollama'
  | 'cloudflare'
  | 'other'

interface ModelOption {
  description?: string
  provider?: ModelProvider
  family?: string
  id: string
  name: string
  price?: string
  badge?: string
  requiresUpgrade?: boolean
  disabled?: boolean
  disabledBadge?: string
}

type ModelEffort = 'low' | 'medium' | 'high' | 'extra' | 'Faster' | 'Balanced' | 'Max'

interface EffortOption {
  id: ModelEffort
  label: string
  description?: string
  badge?: string
  requiresUpgrade?: boolean
}

interface ModelPickerProps {
  className?: string
  defaultValue?: string
  models: ModelOption[]
  moreModels?: ModelOption[]
  onValueChange?: (value: string) => void
  value?: string
  effort?: ModelEffort
  defaultEffort?: ModelEffort
  effortOptions?: EffortOption[]
  effortDescription?: string
  onEffortChange?: (effort: ModelEffort) => void
  onUpgrade?: (modelId: string) => void
  onEffortUpgrade?: (effortId: ModelEffort) => void
  footer?: ReactNode
  side?: 'top' | 'bottom'
  align?: 'start' | 'end' | 'center'
  moreModelsLabel?: string
  effortTriggerLabel?: string
}

const surface =
  'w-[min(20.5rem,calc(100vw-1.5rem))] sm:w-80 max-h-[min(65dvh,var(--available-height,480px))] overflow-y-auto rounded-[16px] bg-card border border-border p-1.5 font-sans text-sm font-[450] tracking-[-0.05px] text-muted-foreground shadow-card outline-none origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-opacity'

const row =
  'flex w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-left outline-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:opacity-50 hover:bg-muted'

const defaultEffortOptions: EffortOption[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'extra', label: 'Extra' },
]

function OpenAIIcon(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 611 611" fill="currentColor" aria-hidden="true" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M252.794 108.802C289.191 99.0484 326.265 110.305 351.148 135.135C385.113 126.072 422.85 134.862 449.492 161.505C476.136 188.149 484.925 225.888 475.862 259.85V259.854C500.696 284.735 511.95 321.81 502.198 358.207C492.447 394.602 464.161 421.084 430.215 430.217C421.083 464.162 394.603 492.448 358.206 502.199C321.812 511.951 284.734 500.693 259.852 475.864C225.887 484.927 188.15 476.137 161.507 449.495C134.864 422.851 126.073 385.111 135.136 351.149C110.304 326.266 99.0496 289.192 108.801 252.795C118.552 216.4 146.84 189.918 180.784 180.785C189.917 146.841 216.396 118.553 252.794 108.802ZM374.292 407.145C374.292 411.271 372.092 415.086 368.517 417.148L283.723 466.102C302.487 480.585 327.555 486.459 352.217 479.852C386.997 470.532 410.068 439.312 410.555 405.006V317.717C410.555 315.08 409.125 312.621 406.843 311.303L374.292 292.509V407.145ZM251.868 415.897C248.296 417.959 243.893 417.959 240.317 415.897L155.526 366.942C152.366 390.436 159.811 415.08 177.866 433.136H177.863C203.325 458.594 241.896 462.962 271.85 446.232L347.449 402.586C349.735 401.268 351.148 398.8 351.148 396.163V358.579L251.868 415.897ZM368.602 220.628C366.319 219.309 363.474 219.318 361.191 220.637L328.641 239.431L427.921 296.749C431.496 298.811 433.697 302.627 433.697 306.752V404.661C455.622 395.654 473.244 376.881 479.851 352.218C489.169 317.442 473.668 281.85 444.201 264.274L368.602 220.628ZM177.303 206.34C155.377 215.348 137.756 234.122 131.148 258.783C121.832 293.561 137.331 329.153 166.799 346.727L242.398 390.373C244.68 391.692 247.525 391.684 249.807 390.366L282.357 371.572L183.078 314.253C179.504 312.189 177.303 308.375 177.303 304.251V206.34ZM259.849 279.145V331.858L305.5 358.213L351.15 331.858V279.145L305.5 252.789L259.849 279.145ZM327.276 144.9C308.512 130.418 283.445 124.543 258.782 131.15C224.002 140.471 200.931 171.691 200.445 205.995V293.286C200.445 295.923 201.875 298.381 204.158 299.7L236.707 318.493V203.856C236.707 199.731 238.909 195.916 242.483 193.853L327.276 144.9ZM433.137 177.867C407.675 152.407 369.103 148.038 339.149 164.769L263.55 208.415C261.265 209.734 259.852 212.202 259.852 214.838V252.423L359.132 195.105C362.703 193.041 367.108 193.041 370.682 195.105L455.473 244.06C458.635 220.567 451.189 195.922 433.135 177.867H433.137Z"
      />
    </svg>
  )
}

function ClaudeIcon(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 256 257" aria-hidden="true" {...props}>
      <path
        fill="#D97757"
        d="m50.228 170.321 50.357-28.257.843-2.463-.843-1.361h-2.462l-8.426-.518-28.775-.778-24.952-1.037-24.175-1.296-6.092-1.297L0 125.796l.583-3.759 5.12-3.434 7.324.648 16.202 1.101 24.304 1.685 17.629 1.037 26.118 2.722h4.148l.583-1.685-1.426-1.037-1.101-1.037-25.147-17.045-27.22-18.017-14.258-10.37-7.713-5.25-3.888-4.925-1.685-10.758 7-7.713 9.397.649 2.398.648 9.527 7.323 20.35 15.75L94.817 91.9l3.889 3.24 1.555-1.102.195-.777-1.75-2.917-14.453-26.118-15.425-26.572-6.87-11.018-1.814-6.61c-.648-2.723-1.102-4.991-1.102-7.778l7.972-10.823L71.42 0 82.05 1.426l4.472 3.888 6.61 15.101 10.694 23.786 16.591 32.34 4.861 9.592 2.592 8.879.973 2.722h1.685v-1.556l1.36-18.211 2.528-22.36 2.463-28.776.843-8.1 4.018-9.722 7.971-5.25 6.222 2.981 5.12 7.324-.713 4.73-3.046 19.768-5.962 30.98-3.889 20.739h2.268l2.593-2.593 10.499-13.934 17.628-22.036 7.778-8.749 9.073-9.657 5.833-4.601h11.018l8.1 12.055-3.628 12.443-11.342 14.388-9.398 12.184-13.48 18.147-8.426 14.518.778 1.166 2.01-.194 30.46-6.481 16.462-2.982 19.637-3.37 8.88 4.148.971 4.213-3.5 8.62-20.998 5.184-24.628 4.926-36.682 8.685-.454.324.519.648 16.526 1.555 7.065.389h17.304l32.21 2.398 8.426 5.574 5.055 6.805-.843 5.184-12.962 6.611-17.498-4.148-40.83-9.721-14-3.5h-1.944v1.167l11.666 11.406 21.387 19.314 26.767 24.887 1.36 6.157-3.434 4.86-3.63-.518-23.526-17.693-9.073-7.972-20.545-17.304h-1.36v1.814l4.73 6.935 25.017 37.59 1.296 11.536-1.814 3.76-6.481 2.268-7.13-1.297-14.647-20.544-15.1-23.138-12.185-20.739-1.49.843-7.194 77.448-3.37 3.953-7.778 2.981-6.48-4.925-3.436-7.972 3.435-15.749 4.148-20.544 3.37-16.333 3.046-20.285 1.815-6.74-.13-.454-1.49.194-15.295 20.999-23.267 31.433-18.406 19.702-4.407 1.75-7.648-3.954.713-7.064 4.277-6.286 25.47-32.405 15.36-20.092 9.917-11.6-.065-1.686h-.583L44.07 198.125l-12.055 1.555-5.185-4.86.648-7.972 2.463-2.593 20.35-13.999-.064.065Z"
      />
    </svg>
  )
}

function ModelProviderIcon({ provider }: { provider?: ModelProvider }) {
  if (!provider) return null
  if (provider === 'usick') return <BrainLogo className="size-4 shrink-0" />
  if (provider === 'claude') return <ClaudeIcon className="size-4 shrink-0" />
  if (provider === 'openai') {
    return <OpenAIIcon className="size-4 shrink-0 scale-150 text-foreground" />
  }
  if (provider === 'deepseek') {
    return (
      <svg
        className="size-4 shrink-0 text-[#4d6bfe]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 13c1.5-3.5 5-6 9-6 4.5 0 8.5 3 9 7-1.5 2.5-4 4-7 4-3 0-5.5-1.5-7-3L3 13Z" />
        <path d="M12 7c-1-2-2.5-3-4-3" />
        <circle cx="8" cy="11.5" r="1" fill="currentColor" />
      </svg>
    )
  }
  if (provider === 'gemini') {
    return (
      <svg
        className="size-4 shrink-0 text-[#4285f4]"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2C12 7.52 7.52 12 2 12c5.52 0 10 4.48 10 10 0-5.52 4.48-10 10-10-5.52 0-10-4.48-10-10Z" />
      </svg>
    )
  }
  if (provider === 'qwen') {
    return (
      <svg
        className="size-4 shrink-0 text-[#615ced]"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 2L3 7v10l9 5 9-5V7l-9-5Zm0 2.3 6.8 3.8L12 11.9 5.2 8.1 12 4.3Zm-7 5.2 6 3.4v6.8l-6-3.4V9.5Zm8 10.2v-6.8l6-3.4v6.8l-6 3.4Z" />
      </svg>
    )
  }
  if (provider === 'kimi') {
    return (
      <svg className="size-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 0 1-4.4 2.26 5.403 5.403 0 0 1-3.14-9.8C12.92 3.04 12.46 3 12 3Z" />
      </svg>
    )
  }
  if (provider === 'llama') {
    return (
      <svg
        className="size-4 shrink-0 text-[#0668E1]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.267-8-12.356-8-5.096 0-5.096 8 0 8 5.09 0 7.26-8 12.356-8Z" />
      </svg>
    )
  }
  if (provider === 'groq') {
    return (
      <svg className="size-4 shrink-0 fill-current text-[#f55036]" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M13 2L3 14h8l-2 8 10-12h-8l2-8z" />
      </svg>
    )
  }
  if (provider === 'ollama') {
    return (
      <svg
        className="size-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 3v4" />
        <path d="M16 3v4" />
        <rect x="5" y="7" width="14" height="13" rx="4" />
        <circle cx="9" cy="12" r="1" fill="currentColor" />
        <circle cx="15" cy="12" r="1" fill="currentColor" />
        <path d="M10 16h4" />
      </svg>
    )
  }
  if (provider === 'openrouter') {
    return (
      <svg
        className="size-4 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <path d="M12 3v7m8 6.5-6-3.5M4 16.5l6-3.5" />
      </svg>
    )
  }
  if (provider === 'cloudflare') {
    return (
      <svg className="size-4 shrink-0 fill-current text-[#f38020]" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96Z" />
      </svg>
    )
  }
  if (provider === 'glm') {
    return (
      <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)" />
        <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)" />
      </svg>
    )
  }
  if (provider === 'minimax') {
    return (
      <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 12v3M8 9v9M12 6v15M16 9v9M20 12v3" />
      </svg>
    )
  }
  return (
    <svg
      className="size-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <rect x="9" y="9" width="6" height="6" />
      <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
    </svg>
  )
}

function ModelPicker({
  className,
  defaultValue,
  models,
  moreModels = [],
  onValueChange,
  value,
  effort,
  defaultEffort = 'medium',
  effortOptions = defaultEffortOptions,
  effortDescription = 'Higher effort gives the model more time to work through complex tasks.',
  onEffortChange,
  onUpgrade,
  onEffortUpgrade,
  footer,
  side = 'bottom',
  align = 'end',
  moreModelsLabel = 'More models',
  effortTriggerLabel = 'Effort',
}: ModelPickerProps) {
  const [internalValue, setInternalValue] = useState(
    defaultValue ?? models.find((model) => !model.requiresUpgrade)?.id ?? '',
  )
  const [internalEffort, setInternalEffort] = useState<ModelEffort>(defaultEffort)
  const [open, setOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [mobileView, setMobileView] = useState<'main' | 'effort' | 'more'>('main')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 639px)')
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const selectedValue = value ?? internalValue
  const selectedEffort = effort ?? internalEffort
  const selectedModel = [...models, ...moreModels].find((model) => model.id === selectedValue)
  const selectedEffortOption =
    effortOptions.find((opt) => opt.id === selectedEffort) ?? effortOptions[0]

  function selectModel(id: string) {
    if (value === undefined) setInternalValue(id)
    onValueChange?.(id)
  }

  function selectEffort(next: ModelEffort) {
    const opt = effortOptions.find((o) => o.id === next)
    if (opt?.requiresUpgrade) {
      onEffortUpgrade?.(next)
      setOpen(false)
      return
    }
    if (effort === undefined) setInternalEffort(next)
    onEffortChange?.(next)
    if (isMobile) setOpen(false)
  }

  function modelRows(items: ModelOption[]) {
    return items.map((model) => {
      const content = (
        <>
          <ModelProviderIcon provider={model.provider} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
              <span className="truncate">{model.name}</span>
              {(model.badge || model.family) && (
                <span className="rounded-sm bg-muted px-1.5 text-[11px] font-medium leading-5 text-muted-foreground">
                  {model.badge ?? model.family}
                </span>
              )}
            </span>
            {model.description && (
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                {model.description}
              </span>
            )}
          </span>
        </>
      )
      if (model.disabled) {
        return (
          <Menu.Item className={row} key={model.id} disabled>
            {content}
            <span className="ml-auto shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {model.disabledBadge ?? 'Limit'}
            </span>
          </Menu.Item>
        )
      }
      return model.requiresUpgrade ? (
        <Menu.Item
          className={row}
          key={model.id}
          disabled={!onUpgrade}
          onClick={() => onUpgrade?.(model.id)}
        >
          {content}
          <span className="shrink-0 rounded-full bg-primary bg-linear-to-b from-[color-mix(in_oklch,var(--primary),var(--primary-foreground)_30%)] to-primary px-2.5 py-1 text-xs font-medium leading-4 text-primary-foreground dark:bg-none">
            Upgrade
          </span>
        </Menu.Item>
      ) : (
        <Menu.RadioItem className={row} key={model.id} value={model.id} closeOnClick>
          {content}
          {model.price && <span className="text-xs text-muted-foreground">{model.price}</span>}
          <Menu.RadioItemIndicator className="ml-auto shrink-0 text-foreground">
            <CheckIcon className="size-4" />
          </Menu.RadioItemIndicator>
        </Menu.RadioItem>
      )
    })
  }

  function renderEffortItems() {
    return (
      <>
        {effortDescription && (
          <p className="px-3 py-2 text-xs leading-5 text-muted-foreground">
            {effortDescription}
          </p>
        )}
        <Menu.RadioGroup
          value={selectedEffort}
          onValueChange={(next: ModelEffort) => selectEffort(next)}
        >
          {effortOptions.map((opt) =>
            opt.requiresUpgrade ? (
              <Menu.Item
                className={row}
                key={opt.id}
                onClick={() => {
                  onEffortUpgrade?.(opt.id)
                  setOpen(false)
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {opt.label}
                    {opt.badge && (
                      <span className="rounded-sm bg-muted px-1.5 text-[11px] font-medium leading-5 text-muted-foreground">
                        {opt.badge}
                      </span>
                    )}
                  </span>
                  {opt.description && (
                    <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                      {opt.description}
                    </span>
                  )}
                </span>
                <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-medium leading-4 text-primary-foreground">
                  Upgrade
                </span>
              </Menu.Item>
            ) : (
              <Menu.RadioItem className={row} key={opt.id} value={opt.id} closeOnClick>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    {opt.label}
                    {opt.badge && (
                      <span className="rounded-sm bg-muted px-1.5 text-[11px] font-medium leading-5 text-muted-foreground">
                        {opt.badge}
                      </span>
                    )}
                  </span>
                  {opt.description && (
                    <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                      {opt.description}
                    </span>
                  )}
                </span>
                <Menu.RadioItemIndicator className="ml-auto shrink-0 text-foreground">
                  <CheckIcon className="size-4" />
                </Menu.RadioItemIndicator>
              </Menu.RadioItem>
            ),
          )}
        </Menu.RadioGroup>
      </>
    )
  }

  return (
    <Menu.Root
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) {
          setMobileView('main')
        }
      }}
    >
      <Menu.Trigger
        render={
          <Button
            className={cn(
              'h-9 sm:h-10 gap-1.5 sm:gap-2 rounded-full px-3 sm:px-3.5 text-[13px] font-medium tracking-[-0.05px] text-foreground',
              className,
            )}
            variant="ghost"
          />
        }
      >
        <ModelProviderIcon provider={selectedModel?.provider} />
        <span className="max-w-[105px] sm:max-w-44 truncate">
          {selectedModel?.name ?? 'Select model'}
        </span>
        <span className="hidden xs:inline sm:inline text-xs text-muted-foreground">
          {selectedEffortOption?.label ?? String(selectedEffort)}
        </span>
        <ChevronDownIcon className="size-3.5 text-muted-foreground transition-[rotate] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] in-data-popup-open:rotate-180" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Backdrop className="fixed inset-0 z-40 bg-black/40 sm:hidden" />
        <Menu.Positioner
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={12}
          className="z-50"
        >
          <Menu.Popup className={surface}>
            {isMobile && mobileView !== 'main' ? (
              <div>
                <button
                  type="button"
                  onClick={() => setMobileView('main')}
                  className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  <ChevronLeftIcon className="size-4" />
                  <span>
                    {mobileView === 'effort' ? effortTriggerLabel : moreModelsLabel}
                  </span>
                </button>
                <Menu.Separator className="mx-2 my-1 h-px bg-border/60" />
                {mobileView === 'effort' ? (
                  renderEffortItems()
                ) : (
                  <Menu.RadioGroup value={selectedValue} onValueChange={selectModel}>
                    {modelRows(moreModels)}
                  </Menu.RadioGroup>
                )}
              </div>
            ) : (
              <>
                <Menu.RadioGroup value={selectedValue} onValueChange={selectModel}>
                  {modelRows(models)}
                </Menu.RadioGroup>
                <Menu.Separator className="mx-3 my-1 h-px bg-border/60" />
                {isMobile ? (
                  <button
                    type="button"
                    onClick={() => setMobileView('effort')}
                    className={cn(row, 'text-foreground')}
                  >
                    <span>{effortTriggerLabel}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {selectedEffortOption?.label ?? String(selectedEffort)}
                    </span>
                    <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                  </button>
                ) : (
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger className={cn(row, 'text-foreground')}>
                      {effortTriggerLabel}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {selectedEffortOption?.label ?? String(selectedEffort)}
                      </span>
                      <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner
                        side="right"
                        align="start"
                        sideOffset={6}
                        collisionPadding={12}
                        className="z-50"
                      >
                        <Menu.Popup className={cn(surface, 'w-72')}>
                          {renderEffortItems()}
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                )}
                {moreModels.length > 0 && (
                  <>
                    <Menu.Separator className="mx-3 my-1 h-px bg-border/60" />
                    {isMobile ? (
                      <button
                        type="button"
                        onClick={() => setMobileView('more')}
                        className={cn(row, 'text-foreground')}
                      >
                        <span>{moreModelsLabel}</span>
                        <span className="ml-auto text-xs text-muted-foreground">
                          {moreModels.length}
                        </span>
                        <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                      </button>
                    ) : (
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger className={cn(row, 'text-foreground')}>
                          {moreModelsLabel}
                          <span className="ml-auto text-xs text-muted-foreground">
                            {moreModels.length}
                          </span>
                          <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner
                            side="right"
                            align="start"
                            sideOffset={6}
                            collisionPadding={12}
                            className="z-50"
                          >
                            <Menu.Popup className={surface}>
                              <Menu.RadioGroup value={selectedValue} onValueChange={selectModel}>
                                {modelRows(moreModels)}
                              </Menu.RadioGroup>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                    )}
                  </>
                )}
                {footer && (
                  <>
                    <Menu.Separator className="mx-3 my-1 h-px bg-border/60" />
                    <div className="px-3 py-2 text-xs leading-5 text-muted-foreground">
                      {footer}
                    </div>
                  </>
                )}
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

const defaultModels: ModelOption[] = [
  {
    id: 'novita:apodex/apodex-1.1-mini',
    name: 'Usick One',
    provider: 'usick',
    badge: 'Default',
    description: 'Flagship multimodal AI & penalaran serbaguna',
  },
  {
    id: 'custom:clario/gpt-5.6-sol',
    name: 'GPT-5.6 Sol',
    provider: 'openai',
    description: 'Professional work and everyday tasks',
  },
  {
    id: 'custom:clario/deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    provider: 'deepseek',
    description: 'Deep reasoning and coding',
  },
  {
    id: 'claude:claude-3-7-sonnet-latest',
    name: 'Claude 3.7 Sonnet',
    provider: 'claude',
    description: 'Everyday tasks and agentic coding',
  },
  {
    id: 'gemini:gemini-3.6-flash',
    name: 'Gemini 3.6 Flash',
    provider: 'gemini',
    description: 'Fast multimodal intelligence',
  },
]

const additionalModels: ModelOption[] = [
  {
    id: 'novita:qwen/qwen3.8-flash',
    name: 'Qwen 3.8 Flash',
    provider: 'qwen',
    description: 'Fast vision & general tasks',
  },
  {
    id: 'novita:moonshotai/kimi-k2-instruct',
    name: 'Kimi K2 Instruct',
    provider: 'kimi',
    description: 'Long-context reasoning',
  },
]

export { ModelPicker, defaultModels, additionalModels }
export type { ModelOption, ModelEffort, EffortOption, ModelPickerProps, ModelProvider }
export default ModelPicker
