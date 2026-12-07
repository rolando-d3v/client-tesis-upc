import BadgeNivel from "../../../../components/nivel_riesgo/BadgeNivel";
import { NIVELES_RIESGO } from "../../../../config/nivelesRiesgo";
import { fechaHora, porcentaje } from "../../formato";
import RadarComportamientoForense from "./RadarComportamientoForense";
import styles from "./reporteForense.module.css";

const SIN_DATO = "Dato no registrado";
const ACCIONES = {
  VISTA: "Consulta",
  DESCARGAR: "Descarga",
  EDITAR: "Edición",
  ELIMINAR: "Eliminación",
  GUARDAR_COPIA: "Guardado de copia",
};
const formato = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });

const mostrar = (valor) => valor == null || valor === "" ? SIN_DATO : valor;
const fecha = (valor) => valor ? fechaHora(valor) : SIN_DATO;
const accion = (valor) => ACCIONES[valor] ?? mostrar(valor);
const puntaje = (valor) => valor == null || valor === "" ? SIN_DATO : `${formato.format(valor * 100)} de 100`;
const volumen = (valor) => valor == null || valor === "" ? SIN_DATO : `${valor} MB`;

function Dato({ etiqueta, valor }) {
  return <div className={styles.dato}><dt>{etiqueta}</dt><dd>{mostrar(valor)}</dd></div>;
}

function Nivel({ nivel }) {
  return typeof nivel === "string" && NIVELES_RIESGO.some(({ id }) => id === nivel.toLowerCase())
    ? <BadgeNivel nivel={nivel} title="Nivel de riesgo del evento" />
    : SIN_DATO;
}

function Senales({ reporte }) {
  const reglas = (reporte.reglas_institucionales ?? []).map(({ codigo, descripcion }) => ({
    codigo, tipo: "Regla institucional", titulo: descripcion || codigo,
  }));
  const motivos = (reporte.motivos_comportamiento ?? []).map(({ codigo, titulo, detalle, severidad }) => ({
    codigo, tipo: "Señal de comportamiento", titulo, detalle, severidad,
  }));
  const senales = [...reglas, ...motivos];
  if (!senales.length) return <p className={styles.nota}>El reporte no conserva señales ni reglas para este evento.</p>;

  return (
    <ul className={styles.senales}>
      {senales.map(({ codigo, tipo, titulo, detalle, severidad }, i) => (
        <li key={`${tipo}-${codigo}-${i}`}>
          <span className={styles.etiqueta}>{tipo}{codigo && ` · ${codigo}`}</span>
          <strong>{mostrar(titulo)}</strong>
          {severidad && <span className={styles.nota}>Severidad de la señal: {severidad}</span>}
          {detalle && <p>{detalle}</p>}
        </li>
      ))}
    </ul>
  );
}

function IdentificacionForense({ data, esConsulta }) {
  const { usuario = {}, evento_detonante: evento = {}, metadata = {} } = data.reporte;

  return (
    <section className={styles.seccion} data-pdf-section="keep">
      <h3>Identificación</h3>
      <div className={styles.evento}>
        <span className={styles.etiqueta}>{esConsulta ? "Evento analizado" : "Evento que originó el bloqueo"}</span>
        <strong>{accion(evento.accion)}</strong>
        <dl className={styles.grilla}>
          <Dato etiqueta="Cuenta" valor={usuario.nombre ?? usuario.id_user ?? data.id_user} />
          <Dato etiqueta="Oficina" valor={usuario.oficina} />
          <Dato etiqueta="Documento" valor={evento.documento ?? evento.id_documento} />
          <Dato etiqueta="Clasificación del documento" valor={evento.clasificacion} />
          <Dato etiqueta="Fecha y hora del evento" valor={fecha(evento.fecha)} />
          <Dato etiqueta="ID del usuario" valor={usuario.id_user ?? data.id_user} />
          <Dato etiqueta="Rol del usuario" valor={usuario.rol} />
          <Dato etiqueta="ID del evento" valor={evento.id_evento} />
          <Dato etiqueta="ID del registro" valor={evento.evento_registro_id} />
          <Dato etiqueta="Origen del evento" valor={evento.origen === "simulador" ? "Simulador" : evento.origen} />
          <Dato etiqueta="Tipo de documento" valor={evento.tipo_documento} />
          <Dato etiqueta="Tamaño del documento" valor={volumen(evento.size_mb)} />
          <Dato etiqueta="Fecha de emisión" valor={fecha(metadata.fecha_emision)} />
          <Dato etiqueta="Responsable de la emisión" valor={metadata.responsable} />
          <Dato etiqueta="Sistema" valor={metadata.sistema} />
        </dl>
      </div>
      {!esConsulta && data.activo === false && (
        <div className={styles.levantamiento}>
          <h4>Desbloqueo registrado</h4>
          <dl className={styles.grilla}>
            <Dato etiqueta="Desbloqueada por" valor={data.desbloqueado_por} />
            <Dato etiqueta="Fecha y hora" valor={fecha(data.fecha_desbloqueo)} />
            <Dato etiqueta="Justificación" valor={data.justificacion_desbloqueo} />
          </dl>
        </div>
      )}
    </section>
  );
}

function ActividadForense({ reporte }) {
  const actividad = reporte.actividad_reciente ?? {};
  const perfil = reporte.perfil_habitual ?? {};
  const antecedentes = reporte.antecedentes ?? [];
  const eventos = [...(actividad.linea_de_tiempo ?? [])].reverse();
  const total = actividad.total_eventos;
  const impacto = actividad.acciones_alto_impacto;

  return (
    <>
      <section className={styles.seccion}>
        <div data-pdf-section="keep">
          <h3>Actividad de las 24 horas hasta el evento</h3>
          <p>{total > 0 && impacto != null
            ? <><strong>{impacto} de {total} eventos</strong> fueron acciones de alto impacto.</>
            : total != null ? `Eventos incluidos en el reporte: ${total}.` : SIN_DATO}</p>
          <p className={styles.nota}>Acciones de alto impacto: descargas, ediciones, eliminaciones y guardados de copia.</p>
          <dl className={styles.grilla}>
            <Dato etiqueta="Documentos distintos" valor={actividad.documentos_distintos} />
            <Dato etiqueta="Eventos fuera de horario" valor={actividad.fuera_de_horario} />
            <Dato etiqueta="Eventos que alcanzaron el umbral de bloqueo" valor={actividad.eventos_sobre_umbral} />
            <Dato etiqueta="Suma del tamaño registrado por evento" valor={volumen(actividad.mb_totales)} />
          </dl>
          {Object.keys(actividad.por_accion ?? {}).length > 0 && (
            <ul className={styles.desglose} aria-label="Eventos por acción">
              {Object.entries(actividad.por_accion).map(([nombre, cantidad]) => <li key={nombre}>{accion(nombre)} <strong>{mostrar(cantidad)}</strong></li>)}
            </ul>
          )}
          {Object.keys(actividad.por_clasificacion ?? {}).length > 0 && (
            <ul className={styles.desglose} aria-label="Eventos por clasificación documental">
              {Object.entries(actividad.por_clasificacion).map(([nombre, cantidad]) => <li key={nombre}>{nombre} <strong>{mostrar(cantidad)}</strong></li>)}
            </ul>
          )}
          <h4>Cronología</h4>
          {total > eventos.length && <p className={styles.nota}>{eventos.length} de {total} eventos incluidos en el reporte.</p>}
        </div>
        {eventos.length ? (
          <div className={styles.tablaScroll} role="region" aria-label="Tabla de actividad" tabIndex={0}>
            <table className={styles.tabla} aria-label="Cronología de actividad">
              <thead>
                <tr>
                  <th scope="col">Fecha y hora</th><th scope="col">Acción</th><th scope="col">Documento</th>
                  <th scope="col">Clasificación</th><th scope="col">Tamaño</th><th scope="col">Puntuación</th><th scope="col">Nivel</th>
                </tr>
              </thead>
              <tbody>
                {eventos.map((evento, i) => (
                  <tr key={`${evento.fecha}-${evento.documento}-${i}`} data-pdf-section="keep">
                    <td>{fecha(evento.fecha)}</td><td>{accion(evento.accion)}</td>
                    <td>{mostrar(evento.documento)}{evento.oficina && <small className={styles.nota}>{evento.oficina}</small>}</td>
                    <td>{mostrar(evento.clasificacion)}</td><td>{volumen(evento.size_mb)}</td>
                    <td>{puntaje(evento.score)}</td><td><Nivel nivel={evento.nivel_riesgo} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.nota}>El reporte no conserva eventos para mostrar en la cronología.</p>}
      </section>

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>Perfil habitual</h3>
        {perfil.disponible ? (
          <dl className={styles.grilla}>
            <Dato etiqueta="Eventos históricos" valor={perfil.eventos_historicos} />
            <Dato etiqueta="Horas habituales" valor={perfil.horas_habituales?.map((h) => `${h.hora} (${h.porcentaje} %)`).join(", ")} />
            <Dato etiqueta="Actividad en fin de semana" valor={perfil.porcentaje_fin_de_semana != null ? `${perfil.porcentaje_fin_de_semana} %` : null} />
            <Dato etiqueta="Eventos por hora (promedio)" valor={perfil.eventos_por_hora_promedio} />
            <Dato etiqueta="Oficinas habituales" valor={perfil.oficinas_habituales?.map((o) => `${o.oficina} (${o.eventos})`).join(", ")} />
          </dl>
        ) : <p className={styles.nota}>{perfil.nota ?? SIN_DATO}</p>}
      </section>

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>Antecedentes de bloqueo</h3>
        {antecedentes.length ? (
          <ul className={styles.antecedentes}>
            {antecedentes.map((a) => (
              <li key={a.codigo}><strong>{mostrar(a.codigo)}</strong> · {fecha(a.fecha_bloqueo)}
                {a.fecha_desbloqueo && <p>Desbloqueado el {fecha(a.fecha_desbloqueo)} por {mostrar(a.desbloqueado_por)}. {mostrar(a.justificacion)}</p>}
              </li>
            ))}
          </ul>
        ) : <p className={styles.nota}>El reporte no registra antecedentes de bloqueo.</p>}
      </section>
    </>
  );
}

function Modelo({ nombre, lectura, datos }) {
  const score = datos?.score;
  return (
    <div className={styles.modelo}>
      <h4>{nombre}</h4>
      <p className={styles.nota}>{lectura}</p>
      {Number.isFinite(score) && (
        <div className={styles.barraModelo} aria-hidden="true">
          <span style={{ width: `${Math.min(1, Math.max(0, score)) * 100}%` }} />
        </div>
      )}
      <dl className={styles.grilla}>
        <Dato etiqueta="Puntuación del modelo" valor={puntaje(datos?.score)} />
        <Dato etiqueta="Peso en la combinación" valor={datos?.peso == null || datos.peso === "" ? null : porcentaje(datos.peso, 0)} />
      </dl>
    </div>
  );
}

function EvaluacionForense({ reporte, esConsulta }) {
  const { evaluacion_modelos: evaluacion = {}, metadata = {} } = reporte;

  return (
    <section className={styles.seccion} data-pdf-section="keep">
      <h3>Evaluación de los modelos</h3>
      <dl className={styles.riesgo}>
        <Dato etiqueta="Puntuación de riesgo" valor={puntaje(evaluacion.score_final)} />
        <Dato etiqueta="Umbral de bloqueo" valor={puntaje(evaluacion.umbral_bloqueo)} />
        <Dato etiqueta="Nivel del evento" valor={<Nivel nivel={evaluacion.nivel_riesgo} />} />
      </dl>
      <p className={styles.nota}>{esConsulta
        ? "La puntuación orienta la revisión del evento."
        : "El sistema bloqueó la cuenta al alcanzar o superar el umbral."}</p>
      <div className={styles.modelos}>
        <Modelo nombre="Isolation Forest" lectura="Evalúa el evento individual." datos={evaluacion.isolation_forest} />
        <Modelo nombre="LSTM Autoencoder" lectura="Evalúa la secuencia reciente de eventos." datos={evaluacion.lstm_autoencoder} />
      </div>
      <dl className={styles.grilla}>
        <Dato etiqueta="Modelo con mayor puntuación individual" valor={evaluacion.modelo_dominante} />
        <Dato etiqueta="Umbral de anomalía" valor={puntaje(evaluacion.umbral_anomalia)} />
        <Dato etiqueta="Versión del modelo" valor={metadata.version_modelo} />
      </dl>
      {evaluacion.escala && <p className={styles.nota}>{evaluacion.escala}</p>}
    </section>
  );
}

export function ContenidoForense({ data, esConsulta }) {
  const reporte = data.reporte;
  const contencion = reporte.accion_contencion ?? {};
  const recomendaciones = reporte.recomendaciones ?? [];
  const integridad = data.integridad_verificada;

  return (
    <>
      {reporte.resumen_ejecutivo && (
        <section className={styles.seccion} data-pdf-section="keep">
          <h3>Resumen ejecutivo</h3>
          <p>{reporte.resumen_ejecutivo}</p>
        </section>
      )}

      <IdentificacionForense data={data} esConsulta={esConsulta} />
      <EvaluacionForense reporte={reporte} esConsulta={esConsulta} />

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>{esConsulta ? "Radar del comportamiento del usuario" : "Radar del comportamiento al bloqueo"}</h3>
        <RadarComportamientoForense reporte={reporte} />
      </section>

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>{esConsulta ? "Análisis del evento" : "Motivos del bloqueo"}</h3>
        <Senales reporte={reporte} />
      </section>

      <ActividadForense reporte={reporte} />

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>{esConsulta ? "Conclusiones y recomendaciones" : "Acción de contención y recomendaciones"}</h3>
        <dl className={styles.grilla}>
          <Dato etiqueta="Medida registrada" valor={contencion.accion?.replaceAll("_", " ").toLowerCase()} />
          <Dato etiqueta="Fecha de la medida" valor={fecha(contencion.fecha)} />
          <Dato etiqueta="Alcance de la medida" valor={contencion.alcance} />
        </dl>
        {recomendaciones.length > 0 && (
          <ol className={styles.antecedentes}>{recomendaciones.map((texto, i) => <li key={`${i}-${texto}`}>{texto}</li>)}</ol>
        )}
      </section>

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>{esConsulta ? "Huella del informe de consulta" : "Cadena de custodia"}</h3>
        <p className={integridad === false && !esConsulta ? styles.discrepancia : styles.nota}>
          {esConsulta ? "Huella calculada para el contenido de esta consulta." :
            integridad === true ? "Integridad verificada. El contenido coincide con la huella registrada al bloquear." :
            integridad === false ? "El contenido difiere de la huella registrada al bloquear." : "Verificación no disponible."}
        </p>
        <dl className={styles.huella}>
          <Dato etiqueta="Huella SHA-256" valor={<code>{mostrar(data.hash_reporte)}</code>} />
        </dl>
      </section>
    </>
  );
}

export function EstadoForense({ data, esConsulta }) {
  if (esConsulta) return <span className={`${styles.estado} ${styles.consulta}`}>Consulta de actividad</span>;
  if (data.activo === true) return <span className={`${styles.estado} ${styles.bloqueada}`}>Cuenta bloqueada</span>;
  if (data.activo === false) return <span className={`${styles.estado} ${styles.liberada}`}>Cuenta desbloqueada</span>;
  return <span className={styles.estado}>Estado no registrado</span>;
}

export function DocumentoForense({ data, esConsulta }) {
  const { metadata = {} } = data.reporte;
  return (
    <>
      <header className={styles.encabezadoDocumento} data-pdf-section="keep">
        <p className={styles.etiqueta}>{metadata.clasificacion_reporte}</p>
        <h2>{metadata.titulo ?? "Reporte forense"}</h2>
        <p>{mostrar(data.codigo ?? metadata.codigo)} · {fecha(metadata.fecha_emision)}</p>
        <EstadoForense data={data} esConsulta={esConsulta} />
        {!esConsulta && data.fecha_bloqueo && <p>Bloqueo registrado el {fecha(data.fecha_bloqueo)}</p>}
      </header>
      <ContenidoForense data={data} esConsulta={esConsulta} />
    </>
  );
}
