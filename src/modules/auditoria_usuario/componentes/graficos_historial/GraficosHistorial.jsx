import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FaCalendarDays, FaChartLine, FaClock } from "react-icons/fa6";
import { infoNivel, nivelDeScore } from "../../../../config/nivelesRiesgo";
import { porcentaje } from "../../../contencion/formato";
import { DIAS_SEMANA, fechaDia, numero, textoPorcentaje } from "../../historial";
import styles from "./graficosHistorial.module.css";

// Una sola serie por gráfico: el título la nombra, sin caja de leyenda. Grilla y ejes en gris recesivo.
const SERIE = "#2563eb";
const GRILLA = "#e2e8f0";
const TICK = { fill: "#64748b", fontSize: 11 };
const diaCorto = (iso) => fechaDia(iso).slice(0, 5);

function Caja({ titulo, filas }) {
  return (
    <div className={styles.tooltip}>
      <strong>{titulo}</strong>
      {filas.filter(Boolean).map(([etiqueta, valor]) => (
        <span key={etiqueta}>
          {etiqueta}<b>{valor}</b>
        </span>
      ))}
    </div>
  );
}

function TooltipDia({ active, payload, conPista }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <Caja
      titulo={fechaDia(d.fecha)}
      filas={[
        ["Eventos", numero(d.eventos)],
        ["Score máximo", porcentaje(d.score_maximo)],
        ["Score promedio", porcentaje(d.score_promedio)],
        d.critico > 0 && ["Críticos", numero(d.critico)],
        d.alto > 0 && ["Altos", numero(d.alto)],
        d.fuera_horario > 0 && ["Fuera de horario", numero(d.fuera_horario)],
        conPista && ["", "Clic para ver los eventos del día"],
      ]}
    />
  );
}

function TooltipFranja({ active, payload, total, rotulo }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <Caja
      titulo={rotulo(d)}
      filas={[
        ["Eventos", `${numero(d.eventos)} (${textoPorcentaje(d.eventos, total)})`],
        ["Riesgo alto o crítico", numero(d.riesgo_alto)],
      ]}
    />
  );
}

// Marca solo los días con riesgo alto o crítico, con el color de su nivel y un anillo blanco.
function PuntoRiesgo({ cx, cy, payload, umbral }) {
  if (cx == null || cy == null || payload.score_maximo < umbral) return null;
  return <circle cx={cx} cy={cy} r={4} fill={infoNivel(nivelDeScore(payload.score_maximo)).color} stroke="#fff" strokeWidth={2} />;
}

function Tarjeta({ icono, titulo, subtitulo, children, datos, ancha = false }) {
  return (
    <section className={ancha ? `${styles.tarjeta} ${styles.ancha}` : styles.tarjeta} data-pdf-section="keep">
      <header>
        <span className={styles.icono}>{icono}</span>
        <div>
          <h3>{titulo}</h3>
          <p>{subtitulo}</p>
        </div>
      </header>
      {children}
      {datos}
    </section>
  );
}

// Equivalente en tabla de cada gráfico: ningún valor depende solo del tooltip.
function TablaDatos({ columnas, filas }) {
  return (
    <details className={styles.datos} data-pdf-ignore="true">
      <summary>Ver datos en tabla</summary>
      <div className={styles.datosScroll}>
        <table>
          <thead>
            <tr>{columnas.map(([titulo]) => <th key={titulo}>{titulo}</th>)}</tr>
          </thead>
          <tbody>
            {filas.map((fila, i) => (
              <tr key={i}>{columnas.map(([titulo, valor]) => <td key={titulo}>{valor(fila)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const fechaDelClic = (estado, datos) => estado?.activeLabel ?? datos[Number(estado?.activeIndex)]?.fecha;

export default function GraficosHistorial({ serieDiaria = [], porHora = [], porDiaSemana = [], referencias, onSeleccionarDia }) {
  const umbralAlto = referencias?.umbral_alto ?? 0.5;
  const umbralCritico = referencias?.umbral_critico ?? 0.75;
  const inicio = referencias?.hora_inicio_laboral ?? 8;
  const fin = referencias?.hora_fin_laboral ?? 16;

  const horas = useMemo(() => porHora.map((h) => ({ ...h, etiqueta: String(h.hora).padStart(2, "0") })), [porHora]);
  const dias = useMemo(() => porDiaSemana.map((d) => ({ ...d, etiqueta: DIAS_SEMANA[d.dia - 1]?.slice(0, 3) })), [porDiaSemana]);
  const totalEventos = useMemo(() => horas.reduce((suma, h) => suma + h.eventos, 0), [horas]);
  const diasRiesgo = serieDiaria.filter((d) => d.score_maximo >= umbralAlto).length;
  const seleccionar = (estado) => {
    const fecha = fechaDelClic(estado, serieDiaria);
    if (fecha && onSeleccionarDia) onSeleccionarDia(fecha);
  };
  const columnasDia = [
    ["Día", (d) => fechaDia(d.fecha)],
    ["Eventos", (d) => numero(d.eventos)],
    ["Score máximo", (d) => porcentaje(d.score_maximo)],
    ["Altos", (d) => numero(d.alto)],
    ["Críticos", (d) => numero(d.critico)],
    ["Fuera de horario", (d) => numero(d.fuera_horario)],
  ];
  const columnasFranja = (rotulo) => [
    ["Franja", rotulo],
    ["Eventos", (d) => numero(d.eventos)],
    ["% del total", (d) => textoPorcentaje(d.eventos, totalEventos)],
    ["Riesgo alto o crítico", (d) => numero(d.riesgo_alto)],
  ];
  const rotuloHora = (d) => `${d.etiqueta}:00 – ${d.etiqueta}:59`;
  const rotuloDia = (d) => DIAS_SEMANA[d.dia - 1];

  if (!serieDiaria.length) return <p className={styles.vacio}>El usuario no tiene eventos para graficar.</p>;

  return (
    <div className={styles.grilla}>
      <Tarjeta
        icono={<FaChartLine aria-hidden="true" />}
        titulo="Score máximo por día" ancha
        subtitulo={`El evento más riesgoso de cada día. ${diasRiesgo} de ${serieDiaria.length} días activos superaron el ${porcentaje(umbralAlto, 0)}. Haz clic en un día para ver sus eventos.`}
        datos={<TablaDatos columnas={columnasDia} filas={serieDiaria} />}
      >
        <div className={styles.lienzo}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 1, height: 240 }}>
            <LineChart data={serieDiaria} margin={{ top: 16, right: 16, bottom: 4, left: -12 }} onClick={seleccionar}
              className={styles.clicable} accessibilityLayer>
              <CartesianGrid vertical={false} stroke={GRILLA} />
              <XAxis dataKey="fecha" tickFormatter={diaCorto} axisLine={{ stroke: GRILLA }} tickLine={false} tick={TICK}
                minTickGap={32} tickMargin={8} />
              <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v) => porcentaje(v, 0)}
                axisLine={false} tickLine={false} tick={TICK} />
              <ReferenceLine y={umbralAlto} stroke={infoNivel("alto").color} strokeDasharray="4 4"
                label={{ value: `Alto ${porcentaje(umbralAlto, 0)}`, position: "insideBottomRight", fill: "#475569", fontSize: 11 }} />
              <ReferenceLine y={umbralCritico} stroke={infoNivel("critico").color} strokeDasharray="4 4"
                label={{ value: `Crítico · bloqueo ${porcentaje(umbralCritico, 0)}`, position: "insideBottomRight", fill: "#475569", fontSize: 11 }} />
              <Tooltip content={<TooltipDia conPista />} cursor={{ stroke: "#94a3b8" }} />
              <Line type="linear" dataKey="score_maximo" name="Score máximo" stroke={SERIE} strokeWidth={2}
                strokeLinejoin="round" strokeLinecap="round" isAnimationActive={false}
                dot={(props) => <PuntoRiesgo key={props.index} {...props} umbral={umbralAlto} />}
                activeDot={{ r: 5, fill: SERIE, stroke: "#fff", strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Tarjeta>

      <Tarjeta
        icono={<FaCalendarDays aria-hidden="true" />}
        titulo="Eventos por día" ancha
        subtitulo="Volumen de actividad. Un pico aislado frente a su ritmo habitual merece revisión."
        datos={<TablaDatos columnas={columnasDia} filas={serieDiaria} />}
      >
        <div className={styles.lienzo}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 1, height: 240 }}>
            <BarChart data={serieDiaria} margin={{ top: 16, right: 16, bottom: 4, left: -12 }} onClick={seleccionar}
              className={styles.clicable} accessibilityLayer>
              <CartesianGrid vertical={false} stroke={GRILLA} />
              <XAxis dataKey="fecha" tickFormatter={diaCorto} axisLine={{ stroke: GRILLA }} tickLine={false} tick={TICK}
                minTickGap={32} tickMargin={8} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={TICK}
                tickFormatter={(v) => Number(v).toLocaleString("es-PE", { notation: "compact" })} />
              <Tooltip content={<TooltipDia conPista />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="eventos" name="Eventos" fill={SERIE} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Tarjeta>

      <Tarjeta
        icono={<FaClock aria-hidden="true" />}
        titulo="Actividad por hora del día"
        subtitulo={`La franja sombreada es la jornada institucional (${String(inicio).padStart(2, "0")}:00–${String(fin).padStart(2, "0")}:00). Lo que cae fuera es acceso fuera de horario.`}
        datos={<TablaDatos columnas={columnasFranja(rotuloHora)} filas={horas} />}
      >
        <div className={styles.lienzo}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 1, height: 240 }}>
            <BarChart data={horas} margin={{ top: 16, right: 16, bottom: 4, left: -12 }} accessibilityLayer>
              <ReferenceArea x1={String(inicio).padStart(2, "0")} x2={String(fin - 1).padStart(2, "0")} fill="#0f172a"
                fillOpacity={0.05} ifOverflow="hidden"
                label={{ value: "Jornada", position: "insideTop", fill: "#475569", fontSize: 11 }} />
              <CartesianGrid vertical={false} stroke={GRILLA} />
              <XAxis dataKey="etiqueta" axisLine={{ stroke: GRILLA }} tickLine={false} tick={TICK} interval={1} tickMargin={8} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={TICK}
                tickFormatter={(v) => Number(v).toLocaleString("es-PE", { notation: "compact" })} />
              <Tooltip content={<TooltipFranja total={totalEventos} rotulo={rotuloHora} />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="eventos" name="Eventos" fill={SERIE} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Tarjeta>

      <Tarjeta
        icono={<FaCalendarDays aria-hidden="true" />}
        titulo="Actividad por día de la semana"
        subtitulo="Sábado y domingo (sombreados) no son días laborables."
        datos={<TablaDatos columnas={columnasFranja(rotuloDia)} filas={dias} />}
      >
        <div className={styles.lienzo}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 1, height: 240 }}>
            <BarChart data={dias} margin={{ top: 16, right: 16, bottom: 4, left: -12 }} accessibilityLayer>
              <ReferenceArea x1="Sáb" x2="Dom" fill="#0f172a" fillOpacity={0.05} ifOverflow="hidden" />
              <CartesianGrid vertical={false} stroke={GRILLA} />
              <XAxis dataKey="etiqueta" axisLine={{ stroke: GRILLA }} tickLine={false} tick={TICK} tickMargin={8} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={TICK}
                tickFormatter={(v) => Number(v).toLocaleString("es-PE", { notation: "compact" })} />
              <Tooltip content={<TooltipFranja total={totalEventos} rotulo={rotuloDia} />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="eventos" name="Eventos" fill={SERIE} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Tarjeta>
    </div>
  );
}
