import type { ReactNode } from "react";
import { EduAvatar } from "@/components/EduAvatar";
import {
  BrandAuthShell,
  BrandButton,
  BrandHeading,
  BrandInput,
  BrandSelectableCard,
} from "@/components/brand/BrandPrimitives";

interface Props {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  step?: { current: number; total: number };
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
  /** Edu's speech-bubble line for this step. Every onboarding screen shows
   *  Edu guiding the child through — this is what changes step to step. */
  eduMessage?: string;
}

export function OnboardingShell({
  eyebrow,
  title,
  subtitle,
  step,
  children,
  footer,
  maxWidth = "max-w-2xl",
  eduMessage,
}: Props) {
  return (
    <BrandAuthShell progress={step ? { ...step, label: "Profile" } : undefined} compact={!step}>
      <div className={maxWidth}>
        {eduMessage && (
          <div className="mb-5">
            <EduAvatar expression="happy" size="lg" message={eduMessage} />
          </div>
        )}
        <BrandHeading eyebrow={eyebrow} title={title} description={subtitle} />
        {children}
        {footer && <div className="mt-5 text-center text-sm text-white/55">{footer}</div>}
      </div>
    </BrandAuthShell>
  );
}

export function PrimaryButton({
  children,
  disabled,
  type = "button",
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
}) {
  return (
    <BrandButton type={type} disabled={disabled} onClick={onClick} className="w-full">
      {children}
    </BrandButton>
  );
}

export function TextField({
  label,
  id,
  type = "text",
  value,
  onChange,
  placeholder,
  required,
  autoComplete,
}: {
  label: string;
  id: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <BrandInput
      id={id}
      type={type}
      label={label}
      value={value}
      required={required}
      placeholder={placeholder}
      autoComplete={autoComplete}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function SelectableCard({
  active,
  onClick,
  title,
  subtitle,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
}) {
  return (
    <BrandSelectableCard
      active={active}
      onClick={onClick}
      title={title}
      description={subtitle}
      icon={icon}
    />
  );
}
