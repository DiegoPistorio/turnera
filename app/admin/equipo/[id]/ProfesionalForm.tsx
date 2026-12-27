"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarProfesional, revisarHorarios, type Semana, type TurnoAfectado } from "../acciones";
import { EditorHorarios } from "./EditorHorarios";

export type ProfesionalInicial = {
  id: number | null;
  nombre: string;
  color: string;
  semana: Semana;
  servicios: number[];
  activo: boolean;
  acceso: boolean;
  email: string;
  tieneUsuario: boolean;
  turnosFuturos: number;
};

// Colores para distinguir a cada profesional en la agenda (legibles sobre fondo oscuro)
const COLORES = ["#ec4899", "#0ea5e9", "#22c55e", "#f97316", "#a855f7", "#eab308", "#ef4444", "#14b8a6"];
const campo =
  "mt-1.5 h-13 w-full rounded-xl border border-borde bg-superficie px-4 text-lg outline-none focus:border-acento focus:ring-2 focus:ring-acento/20";

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-xl border px-3 py-2.5 font-semibold transition-colors ${
        activo ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
      }`}
    >
      {children}
    </button>
  );
}

function Interruptor({
  titulo,
  detalle,
  valor,
  onChange,
}: {
  titulo: string;
  detalle: string;
  valor: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-2xl border border-borde bg-superficie px-4 py-3">
      <span>
        <span className="block font-semibold">{titulo}</span>
        <span className="text-sm text-suave">{detalle}</span>
      </span>
      <input
        type="checkbox"
        checked={valor}
        onChange={(e) => onChange(e.target.checked)}
        className="size-6 shrink-0 accent-[var(--color-acento)]"
      />
    </label>
  );
}

export function ProfesionalForm({
  inicial,
  servicios,
  locales,
  spa,
}: {
  inicial: ProfesionalInicial;
  servicios: { id: number; nombre: string; activo: boolean }[];
  locales: { id: number; nombre: string }[];
  spa: boolean;
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(inicial.nombre);
  const [color, setColor] = useState(inicial.color || COLORES[0]);
  const [semana, setSemanaEditada] = useState<Semana>(inicial.semana);
  // Turnos futuros que quedan fuera del horario nuevo: se muestran antes de guardar (null = no se revisó)
  const [afectados, setAfectados] = useState<TurnoAfectado[] | null>(null);
  const [elegidos, setElegidos] = useState<number[]>(inicial.servicios);
  const [activo, setActivo] = useState(inicial.activo);
  const [acceso, setAcceso] = useState(inicial.acceso);
  const [email, setEmail] = useState(inicial.email);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const colores = COLORES.includes(color) ? COLORES : [color, ...COLORES];
  const alternar = (lista: number[], x: number) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);

  function setSemana(s: Semana) {
    setSemanaEditada(s);
    setAfectados(null);
  }

  // `igual`: ya vio los turnos que quedan fuera del horario y guarda de todos modos
  function guardar(igual = false) {
    setError(null);
    if (!igual && !activo && inicial.activo && inicial.turnosFuturos > 0) {
      const ok = window.confirm(
        `${inicial.nombre} tiene ${inicial.turnosFuturos} turnos reservados a futuro. Al desactivarlo deja de recibir reservas nuevas, pero esos turnos siguen en la agenda: avisale a esos clientes. ¿Continuar?`
      );
      if (!ok) return;
    }
    iniciar(async () => {
      if (!igual && inicial.id !== null && inicial.turnosFuturos > 0) {
        const revision = await revisarHorarios(inicial.id, semana);
        if (revision.error) {
          setError(revision.error);
          return;
        }
        if (revision.turnos?.length) {
          setAfectados(revision.turnos);
          return;
        }
      }
      const r = await guardarProfesional({
        id: inicial.id,
        nombre,
        color,
        semana,
        servicios: elegidos,
        activo,
        acceso,
        email,
        password,
      });
      if (r.error) {
        setError(r.error);
        return;
      }
      router.push("/admin/equipo");
      router.refresh();
    });
  }

  return (
    <div className="space-y-7 px-5 pb-40 pt-4">
      <label className="block">
        <span className="text-sm font-medium">Nombre</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />
      </label>

      <div>
        <span className="text-sm font-medium">Color en la agenda</span>
        <div className="mt-2 flex flex-wrap gap-3">
          {colores.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              className={`size-10 rounded-full ring-offset-2 ring-offset-fondo ${color === c ? "ring-2 ring-texto" : ""}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div>
        <span className="text-sm font-medium">Horarios</span>
        <p className="text-sm text-suave">
          {locales.length > 1
            ? "Elegí en qué local atiende cada día y en qué horario. Si corta al mediodía, agregá un segundo horario."
            : "Elegí qué días atiende y en qué horario. Si corta al mediodía, agregá un segundo horario."}
        </p>
        <EditorHorarios semana={semana} onChange={setSemana} locales={locales} spa={spa} />
      </div>

      <div>
        <span className="text-sm font-medium">Servicios que hace</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {servicios.map((s) => (
            <Chip key={s.id} activo={elegidos.includes(s.id)} onClick={() => setElegidos((l) => alternar(l, s.id))}>
              {s.nombre}
              {!s.activo && <span className="ml-1 text-xs opacity-70">(pausado)</span>}
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Interruptor
          titulo="Acceso al panel"
          detalle="Entra con su usuario y ve solo sus turnos."
          valor={acceso}
          onChange={setAcceso}
        />
        {acceso && (
          <div className="space-y-4 rounded-2xl border border-borde p-4">
            <label className="block">
              <span className="text-sm font-medium">Email para entrar</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                className={campo}
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">
                {inicial.tieneUsuario ? "Nueva contraseña" : "Contraseña"}
              </span>
              <span className="ml-2 text-sm text-suave">
                {inicial.tieneUsuario ? "dejala vacía para no cambiarla" : "mínimo 8 caracteres"}
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className={campo}
              />
            </label>
          </div>
        )}
      </div>

      <Interruptor
        titulo="Activo"
        detalle="Si lo desactivás, deja de aparecer para reservar."
        valor={activo}
        onChange={setActivo}
      />

      <div
        className="fixed inset-x-0 bottom-0 border-t border-borde bg-fondo/95 px-5 pt-3 backdrop-blur"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto max-w-2xl">
          {error && (
            <p role="alert" className="mb-3 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
              {error}
            </p>
          )}
          {afectados && (
            <div role="alert" className="mb-3 max-h-[45dvh] overflow-y-auto rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm">
              <p className="font-semibold text-amber-200">
                {afectados.length === 1
                  ? "1 turno ya reservado queda fuera de este horario:"
                  : `${afectados.length} turnos ya reservados quedan fuera de este horario:`}
              </p>
              <ul className="mt-2 space-y-1">
                {afectados.map((t) => (
                  <li key={t.id}>
                    {t.cuando}, {t.cliente} ({t.servicio}), {t.motivo}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-suave">
                No se cancelan solos: si guardás igual, siguen en la agenda. Avisales o cambialos de horario.
              </p>
            </div>
          )}
          <button
            onClick={() => guardar(afectados !== null)}
            disabled={pendiente}
            className="h-14 w-full rounded-2xl bg-acento text-lg font-semibold text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {pendiente ? "Guardando…" : afectados ? "Guardar igual" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
