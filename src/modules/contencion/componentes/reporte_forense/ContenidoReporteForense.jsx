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
const MEDIDAS = {
  BLOQUEO_AUTOMATICO_DE_CUENTA: "Bloqueo automático de la cuenta",
  CONSULTA_FORENSE: "Consulta forense",
};
const formato = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 1 });

const mostrar = (valor) => valor == null || valor === "" ? SIN_DATO : valor;
const fecha = (valor) => valor ? fechaHora(valor) : SIN_DATO;
const accion = (valor) => ACCIONES[valor] ?? mostrar(valor);
const volumen = (valor) => valor == null || valor === "" ? SIN_DATO : `${valor} MB`;

function numeroPuntaje(valor) {
  if (typeof valor !== "number" && (typeof valor !== "string" || !valor.trim())) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 && numero <= 1 ? numero : null;
}

function puntaje(valor) {
  const numero = numeroPuntaje(valor);
  return numero === null ? SIN_DATO : `${formato.format(numero * 100)} de 100`;
}

function Dato({ etiqueta, valor }) {
  return <div className={styles.dato}><dt>{etiqueta}</dt><dd>{mostrar(valor)}</dd></div>;
}

function TituloSeccion({ id, children }) {
  return <h3 id={id} tabIndex={id ? -1 : undefined}>{children}</h3>;
}

function Nivel({ nivel }) {
  return typeof nivel === "string" && NIVELES_RIESGO.some(({ id }) => id === nivel.toLowerCase())
    ? <BadgeNivel nivel={nivel} title="Nivel de riesgo del evento" />
    : SIN_DATO;
}

function ResumenForense({ data, esConsulta, id }) {
  const { resumen_ejecutivo, usuario, evento_detonante, evaluacion_modelos } = data.reporte;
  const score = numeroPuntaje(evaluacion_modelos?.score_final);
  const umbral = numeroPuntaje(evaluacion_modelos?.umbral_bloqueo);

  return (
    <section className={`${styles.seccion} ${styles.resumen}`} data-pdf-section="keep">
      <TituloSeccion id={id}>Resumen ejecutivo</TituloSeccion>
      <div className={styles.resumenGrilla}>
        <div className={styles.riesgo}>
          <dl className={styles.riesgoDatos}>
            <div className={styles.dato}>
              <dt>Puntuación de riesgo</dt>
              <dd className={styles.riesgoValor}>
                {score === null ? SIN_DATO : <><strong>{formato.format(score * 100)}</strong> de 100</>}
              </dd>
            </div>
            <Dato etiqueta="Nivel del evento" valor={<Nivel nivel={evaluacion_modelos?.nivel_riesgo} />} />
          </dl>
          {score !== null && (
            <div className={styles.escalaRiesgo} aria-hidden="true">
              <span className={styles.escalaPuntaje} style={{ width: `${score * 100}%` }} />
              {umbral !== null && <span className={styles.marcaUmbral} style={{ left: `${umbral * 100}%` }} />}
            </div>
          )}
          <p className={styles.umbral}>Umbral de bloqueo <strong>{puntaje(umbral)}</strong></p>
        </div>
        <dl className={styles.contexto}>
          <Dato etiqueta="Cuenta" valor={usuario?.nombre ?? usuario?.id_user ?? data.id_user} />
          <Dato etiqueta={esConsulta ? "Acción analizada" : "Acción que originó el bloqueo"} valor={accion(evento_detonante?.accion)} />
          <Dato etiqueta="Documento" valor={evento_detonante?.documento ?? evento_detonante?.id_documento} />
          <Dato etiqueta="Fecha y hora del evento" valor={fecha(evento_detonante?.fecha)} />
        </dl>
      </div>
      {resumen_ejecutivo && <p className={styles.textoResumen}>{resumen_ejecutivo}</p>}
    </section>
  );
}

const POLITICA_TEXTO_ANTERIOR = "documento SECRETO o RESERVADO";

// Los reportes y eventos guardados antes de separar SECRETO (crítico) de RESERVADO (alto) traen un texto
// genérico para la regla de política. Se muestra según la clasificación del propio evento; el reporte
// guardado y su hash no se modifican.
function descripcionRegla({ codigo, descripcion }, clasificacion) {
  const clasif = String(clasificacion ?? "").toUpperCase();
  if (codigo === "E_POLITICA_CLASIFICADO_SIN_PRIVILEGIO" && descripcion?.includes(POLITICA_TEXTO_ANTERIOR)
    && (clasif === "SECRETO" || clasif === "RESERVADO")) {
    return descripcion.replace(POLITICA_TEXTO_ANTERIOR, `documento ${clasif}`);
  }
  return descripcion;
}

function Senales({ reporte }) {
  const clasificacion = reporte.evento_detonante?.clasificacion;
  const reglas = (reporte.reglas_institucionales ?? []).map((regla) => ({
    codigo: regla.codigo, tipo: "Regla institucional", titulo: descripcionRegla(regla, clasificacion) || regla.codigo,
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
          <span className={styles.etiqueta}>{tipo}{codigo && <code>{codigo}</code>}</span>
          <strong>{mostrar(titulo)}</strong>
          {severidad && <span className={styles.nota}>Severidad de la señal: {severidad}</span>}
          {detalle && <p>{detalle}</p>}
        </li>
      ))}
    </ul>
  );
}

function IdentificacionForense({ data, esConsulta, id }) {
  const usuario = data.reporte.usuario ?? {};
  const evento = data.reporte.evento_detonante ?? {};
  const metadata = data.reporte.metadata ?? {};

  return (
    <section className={styles.seccion} data-pdf-section="keep">
      <TituloSeccion id={id}>Identificación</TituloSeccion>
      <div className={styles.ficha}>
        <h4>Cuenta involucrada</h4>
        <dl className={styles.grilla}>
          <Dato etiqueta="Cuenta" valor={usuario.nombre ?? usuario.id_user ?? data.id_user} />
          <Dato etiqueta="ID del usuario" valor={usuario.id_user ?? data.id_user} />
          <Dato etiqueta="Rol del usuario" valor={usuario.rol} />
          <Dato etiqueta="Oficina" valor={usuario.oficina} />
        </dl>
      </div>
      <div className={styles.ficha}>
        <h4>{esConsulta ? "Evento analizado" : "Evento que originó el bloqueo"}</h4>
        <dl className={styles.grilla}>
          <Dato etiqueta="Acción" valor={accion(evento.accion)} />
          <Dato etiqueta="Fecha y hora del evento" valor={fecha(evento.fecha)} />
          <Dato etiqueta="Documento" valor={evento.documento ?? evento.id_documento} />
          <Dato etiqueta="Clasificación del documento" valor={evento.clasificacion} />
          <Dato etiqueta="Tipo de documento" valor={evento.tipo_documento} />
          <Dato etiqueta="Tamaño del documento" valor={volumen(evento.size_mb)} />
          <Dato etiqueta="Origen del evento" valor={evento.origen === "simulador" ? "Simulador" : evento.origen} />
          <Dato etiqueta="ID del evento" valor={evento.id_evento} />
          <Dato etiqueta="ID del registro" valor={evento.evento_registro_id} />
        </dl>
      </div>
      <div className={styles.ficha}>
        <h4>Emisión del reporte</h4>
        <dl className={styles.grilla}>
          <Dato etiqueta="Fecha de emisión" valor={fecha(metadata.fecha_emision)} />
          <Dato etiqueta="Responsable de la emisión" valor={metadata.responsable} />
          <Dato etiqueta="Sistema" valor={metadata.sistema} />
        </dl>
      </div>
    </section>
  );
}

function ActividadForense({ reporte, id }) {
  const actividad = reporte.actividad_reciente ?? {};
  const perfil = reporte.perfil_habitual ?? {};
  const antecedentes = reporte.antecedentes ?? [];
  const eventos = [...(actividad.linea_de_tiempo ?? [])].reverse();
  const total = actividad.total_eventos;
  const impacto = actividad.acciones_alto_impacto;
  const porAccion = Object.entries(actividad.por_accion ?? {});
  const porClasificacion = Object.entries(actividad.por_clasificacion ?? {});

  return (
    <>
      <section className={styles.seccion}>
        <div className={styles.bloqueActividad} data-pdf-section="keep">
          <TituloSeccion id={id}>Actividad de las 24 horas hasta el evento</TituloSeccion>
          <p>{total > 0 && impacto != null
            ? <><strong>{impacto} de {total} eventos</strong> fueron acciones de alto impacto.</>
            : total != null ? `Eventos incluidos en el reporte: ${total}.` : SIN_DATO}</p>
          <p className={styles.nota}>Se consideran de alto impacto las descargas, ediciones, eliminaciones y copias.</p>
          <dl className={`${styles.grilla} ${styles.actividadDatos}`}>
            <Dato etiqueta="Documentos distintos" valor={actividad.documentos_distintos} />
            <Dato etiqueta="Eventos fuera de horario" valor={actividad.fuera_de_horario} />
            <Dato etiqueta="Eventos que alcanzaron el umbral de bloqueo" valor={actividad.eventos_sobre_umbral} />
            <Dato etiqueta="Suma del tamaño registrado por evento" valor={volumen(actividad.mb_totales)} />
          </dl>
          {porAccion.length > 0 && (
            <div className={styles.desgloseGrupo}>
              <h4>Por acción</h4>
              <ul className={styles.desglose}>
                {porAccion.map(([nombre, cantidad]) => <li key={nombre}>{accion(nombre)} <strong>{mostrar(cantidad)}</strong></li>)}
              </ul>
            </div>
          )}
          {porClasificacion.length > 0 && (
            <div className={styles.desgloseGrupo}>
              <h4>Por clasificación documental</h4>
              <ul className={styles.desglose}>
                {porClasificacion.map(([nombre, cantidad]) => <li key={nombre}>{nombre} <strong>{mostrar(cantidad)}</strong></li>)}
              </ul>
            </div>
          )}
          <div className={styles.cabeceraCronologia}>
            <h4>Cronología</h4>
            {total > eventos.length && <p className={styles.nota}>{eventos.length} de {total} eventos incluidos en la tabla.</p>}
          </div>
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
  const score = numeroPuntaje(datos?.score);
  return (
    <div className={styles.modelo}>
      <h4>{nombre}</h4>
      <p className={styles.nota}>{lectura}</p>
      {score !== null && (
        <div className={styles.barraModelo} aria-hidden="true">
          <span style={{ width: `${score * 100}%` }} />
        </div>
      )}
      <dl className={styles.grilla}>
        <Dato etiqueta="Puntuación del modelo" valor={puntaje(score)} />
        <Dato etiqueta="Peso en la combinación" valor={datos?.peso == null || datos.peso === "" ? null : porcentaje(datos.peso, 0)} />
      </dl>
    </div>
  );
}

function EvaluacionForense({ reporte, esConsulta, id }) {
  const evaluacion = reporte.evaluacion_modelos ?? {};
  const metadata = reporte.metadata ?? {};

  return (
    <section className={styles.seccion} data-pdf-section="keep">
      <TituloSeccion id={id}>Evaluación de los modelos</TituloSeccion>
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

function AccionesForenses({ data, esConsulta, id }) {
  const contencion = data.reporte.accion_contencion ?? {};
  const recomendaciones = data.reporte.recomendaciones ?? [];
  const medida = MEDIDAS[contencion.accion] ?? contencion.accion?.replaceAll("_", " ").toLowerCase();

  return (
    <section className={styles.seccion} data-pdf-section="keep">
      <TituloSeccion id={id}>{esConsulta ? "Conclusiones y recomendaciones" : "Acción de contención y recomendaciones"}</TituloSeccion>
      <dl className={styles.grilla}>
        <Dato etiqueta="Medida registrada" valor={medida} />
        <Dato etiqueta="Fecha de la medida" valor={fecha(contencion.fecha)} />
        <Dato etiqueta="Alcance de la medida" valor={contencion.alcance} />
      </dl>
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
      {recomendaciones.length > 0 && (
        <div className={styles.recomendaciones}>
          <h4>Recomendaciones al emitir el reporte</h4>
          <ol>{recomendaciones.map((texto, i) => <li key={`${i}-${texto}`}>{texto}</li>)}</ol>
        </div>
      )}
    </section>
  );
}

export function ContenidoForense({ data, esConsulta, prefijoSecciones }) {
  const { reporte } = data;
  const integridad = data.integridad_verificada;
  const id = (clave) => prefijoSecciones ? `${prefijoSecciones}-${clave}` : undefined;

  return (
    <>
      <ResumenForense data={data} esConsulta={esConsulta} id={id("resumen")} />

      <div className={styles.prioridades}>
        <section className={styles.seccion} data-pdf-section="keep">
          <TituloSeccion id={id("motivos")}>{esConsulta ? "Análisis del evento" : "Motivos del bloqueo"}</TituloSeccion>
          <Senales reporte={reporte} />
        </section>
        <AccionesForenses data={data} esConsulta={esConsulta} id={id("acciones")} />
      </div>

      <IdentificacionForense data={data} esConsulta={esConsulta} id={id("identificacion")} />
      <ActividadForense reporte={reporte} id={id("actividad")} />
      <EvaluacionForense reporte={reporte} esConsulta={esConsulta} id={id("modelos")} />

      <section className={styles.seccion} data-pdf-section="keep">
        <h3>{esConsulta ? "Radar del comportamiento del usuario" : "Radar del comportamiento al bloqueo"}</h3>
        <RadarComportamientoForense reporte={reporte} />
      </section>

      <section className={styles.seccion} data-pdf-section="keep">
        <TituloSeccion id={id("custodia")}>{esConsulta ? "Huella del informe de consulta" : "Cadena de custodia"}</TituloSeccion>
        <p className={`${styles.nota} ${styles.integridad} ${!esConsulta && integridad === false ? styles.discrepancia : ""}`}>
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
  const metadata = data.reporte.metadata ?? {};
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
