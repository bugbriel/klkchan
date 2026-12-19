"use client";
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef } from "react";
import Icon from "./Icon";

type Props = Omit<ComponentPropsWithoutRef<"input">, "type"> & { description?: string };

export default function PasswordInput({ description = "contraseña", id, style, ...props }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const input = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const form = input.current?.form;
    const hide = () => setVisible(false);
    form?.addEventListener("submit", hide, true);
    return () => form?.removeEventListener("submit", hide, true);
  }, []);

  return <span className="relative block">
    <input {...props} id={inputId} ref={input} type={visible ? "text" : "password"} style={{ ...style, paddingRight: "3rem" }} />
    <button type="button" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-muted hover:text-red"
      aria-label={`${visible ? "Ocultar" : "Mostrar"} ${description}`} aria-controls={inputId}
      onMouseDown={event => event.preventDefault()} onClick={() => setVisible(value => !value)}>
      <Icon name={visible ? "eyeOff" : "eye"} />
    </button>
  </span>;
}
