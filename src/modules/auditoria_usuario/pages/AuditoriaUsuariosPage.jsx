import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { FaArrowRight, FaLock, FaMagnifyingGlass, FaUserShield } from "react-icons/fa6";
import { useBuscarUsuarios } from "../../../api/apiContencion";
import BadgeNivel from "../../../components/nivel_riesgo/BadgeNivel";
import { nivelDeScore } from "../../../config/nivelesRiesgo";
import { fechaHora, porcentaje } from "../../contencion/formato";
import { idUsuarioValido, numero } from "../historial";
import styles from "./auditoriaUsuarios.module.css";

export default function AuditoriaUsuariosPage() {
  const navigate = useNavigate();
  const [texto, setTexto] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const { data: usuarios = [], isLoading, isError, isFetching, isPlaceholderData } = useBuscarUsuarios(busqueda);

  // Espera a que se deje de escribir antes de consultar.
  useEffect(() => {
    const espera = setTimeout(() => setBusqueda(texto.trim()), 350);
    return () => clearTimeout(espera);
  }, [texto]);

  const abrir = (e) => {
    e.preventDefault();
    const id = idUsuarioValido(texto);
    // Un ID completo abre directamente su historial; si no, se usa el primer resultado.
    if (id && usuarios.some((u) => String(u.id_user) === id)) navigate(`/auditoria/usuarios/${id}`);
    else if (usuarios.length === 1) navigate(`/auditoria/usuarios/${usuarios[0].id_user}`);
  };

  return (
    <div className={styles.page}>
      <header>
        <h1><FaUserShield aria-hidden="true" /> Auditoría de usuarios</h1>
        <p>
          Revise toda la actividad registrada de un usuario monitoreado: hallazgos, evolución del riesgo, horarios,
          documentos, oficinas, bloqueos y cada evento con su informe forense. Consultar no modifica el estado de la cuenta.
        </p>
      </header>

      <form className={styles.buscador} onSubmit={abrir} role="search">
        <FaMagnifyingGlass aria-hidden="true" />
        <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={100} autoFocus
          placeholder="Buscar por nombre o ID (DNI) del usuario…" aria-label="Buscar usuario por nombre o ID" />
      </form>

      <section className={styles.panel}>
        <header>
          <h2>{busqueda ? `Resultados para «${busqueda}»` : "Usuarios con mayor riesgo"}</h2>
          <p>{busqueda ? "Ordenados por el score más alto que alcanzaron." : "Sin búsqueda se muestran primero los usuarios cuyo evento más riesgoso tuvo el score más alto."}</p>
        </header>
        {isLoading && <p className={styles.vacio}>Cargando usuarios…</p>}
        {isError && <p className={styles.vacio}>No se pudo consultar la lista de usuarios.</p>}
        {!isLoading && !isError && !usuarios.length && <p className={styles.vacio}>Ningún usuario coincide con la búsqueda.</p>}
        {usuarios.length > 0 && (
          <div className={styles.scroll} style={{ opacity: isFetching && isPlaceholderData ? 0.6 : 1 }}>
            <table>
              <thead>
                <tr>
                  <th>Usuario</th><th>Rol · oficina principal</th><th>Eventos</th><th>Score máximo</th>
                  <th>Altos</th><th>Críticos</th><th>Último evento</th><th>Cuenta</th><th aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id_user}>
                    <td>
                      <Link to={`/auditoria/usuarios/${u.id_user}`} className={styles.nombre}>{u.nombre?.trim() || "Sin nombre"}</Link>
                      <small>ID {u.id_user}</small>
                    </td>
                    <td>{u.rol ?? "—"}<small>{u.oficina ?? "—"}</small></td>
                    <td className={styles.num}>{numero(u.eventos)}</td>
                    <td><BadgeNivel nivel={nivelDeScore(u.score_maximo)}>{porcentaje(u.score_maximo)}</BadgeNivel></td>
                    <td className={styles.num}>{numero(u.altos)}</td>
                    <td className={styles.num}>{numero(u.criticos)}</td>
                    <td className={styles.nowrap}>{fechaHora(u.ultimo_evento)}</td>
                    <td>{u.cuenta_bloqueada ? <span className={styles.bloqueada}><FaLock aria-hidden="true" /> Bloqueada</span> : "Activa"}</td>
                    <td>
                      <Link to={`/auditoria/usuarios/${u.id_user}`} className={styles.ver}>
                        Ver historial <FaArrowRight aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
