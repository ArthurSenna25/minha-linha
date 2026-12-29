import type { ChangeEvent } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./icon";

export interface TextFieldProps {
  label: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  /** Erro diz o que fazer ("Não achei esse endereço. Toque para marcar no mapa."). */
  error?: string;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
  name?: string;
  onChange?: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  /** Mostra o botão "Falar". */
  onVoice?: () => void;
  id?: string;
  className?: string;
  /** Para senha: "password". */
  type?: "text" | "password";
  autoComplete?: string;
  autoCapitalize?: "none" | "sentences";
  /** Teclado do celular: "numeric" abre só os números. */
  inputMode?: "text" | "numeric";
}

export function idDoCampo(label: string): string {
  return "ml-f-" + label.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase();
}

/** Campo grande (64 px, texto 20 px) com rótulo sempre visível. Só na conferência, na base. */
export function TextField({
  label,
  value,
  defaultValue,
  placeholder,
  hint,
  error,
  multiline = false,
  rows = 3,
  disabled,
  name,
  onChange,
  onVoice,
  id,
  className,
  type = "text",
  autoComplete,
  autoCapitalize,
  inputMode,
}: TextFieldProps) {
  const campoId = id ?? idDoCampo(label);
  const describedBy = error ? `${campoId}-err` : hint ? `${campoId}-hint` : undefined;
  const comum = {
    id: campoId,
    name,
    className: "ml-field__input",
    value,
    defaultValue,
    placeholder,
    onChange,
    disabled,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
  };
  return (
    <div className={cn("ml-field", error && "is-error", className)}>
      <label className="ml-field__label" htmlFor={campoId}>
        {label}
      </label>
      <div className="ml-field__row">
        {multiline ? <textarea {...comum} rows={rows} /> : <input {...comum} type={type} autoComplete={autoComplete} autoCapitalize={autoCapitalize} inputMode={inputMode} spellCheck={false} />}
        {onVoice ? (
          <button type="button" className="ml-field__voice" onClick={onVoice}>
            <Icon name="mic" />
            Falar
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="ml-field__error" id={`${campoId}-err`}>
          <Icon name="x" size={20} />
          {error}
        </p>
      ) : hint ? (
        <p className="ml-field__hint" id={`${campoId}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
