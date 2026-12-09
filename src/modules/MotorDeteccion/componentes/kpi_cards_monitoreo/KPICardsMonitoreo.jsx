import React from "react";
import styles from "./KPICardsMonitoreo.module.css";
import { infoNivel, nivelDeScore } from "../../../../config/nivelesRiesgo";
import {
  FaShieldHalved,
  FaTriangleExclamation,
  FaCircleExclamation,
  FaWaveSquare,
} from "react-icons/fa6";

export default function KPICardsMonitoreo({
  conHistorial = false,
  totalEventos = 0,
  totalCriticos = 0,
  totalAnomalias = 0,
  totalConPrediccion = totalEventos,
  scorePromedio = "0.000",
  mostrarScorePromedio = true,
  onFilterClick,
}) {
  const porcentajeCriticos =
    totalEventos > 0 ? ((totalCriticos / totalEventos) * 100).toFixed(1) : "0.0";
  const porcentajeAnomalias =
    totalConPrediccion > 0 ? ((totalAnomalias / totalConPrediccion) * 100).toFixed(1) : "0.0";

  return (
    <div className={styles.grid}>
      {/* 1. Total Eventos en Sesión */}
      <div
        className={styles.card}
        style={{ cursor: "pointer" }}
        onClick={() => onFilterClick && onFilterClick("todos")}
        title="Click para ver todos los eventos recibidos"
      >
        <div className={`${styles.iconWrapper} ${styles.iconTotal}`}>
          <FaShieldHalved />
        </div>
        <div className={styles.info}>
          <span className={styles.label}>{conHistorial ? "Eventos del simulador" : "Eventos en Sesión"}</span>
          <span className={styles.value}>{totalEventos.toLocaleString()}</span>
          <span className={styles.subtext}>{conHistorial ? "Incluye el historial recuperado" : "Flujo continuo en tiempo real"}</span>
        </div>
      </div>

      {/* 2. Amenazas Críticas */}
      <div
        className={styles.card}
        style={{ cursor: "pointer" }}
        onClick={() => onFilterClick && onFilterClick("critico")}
        title="Click para filtrar solo eventos críticos"
      >
        <div className={`${styles.iconWrapper} ${styles.iconCritico}`}>
          <FaTriangleExclamation />
        </div>
        <div className={styles.info}>
          <span className={styles.label}>Amenazas Críticas</span>
          <span className={styles.value} style={{ color: infoNivel("critico").color }}>
            {totalCriticos.toLocaleString()}
          </span>
          <span className={styles.subtext}>
            {porcentajeCriticos}% del flujo monitoreado
          </span>
        </div>
      </div>

      {/* 3. Anomalías ML Detectadas */}
      <div
        className={styles.card}
        style={{ cursor: "pointer" }}
        onClick={() => onFilterClick && onFilterClick("anomalia")}
        title="Click para filtrar solo anomalías ML"
      >
        <div className={`${styles.iconWrapper} ${styles.iconAlto}`}>
          <FaCircleExclamation />
        </div>
        <div className={styles.info}>
          <span className={styles.label}>Anomalías Detectadas</span>
          <span className={styles.value} style={{ color: infoNivel("alto").color }}>
            {totalAnomalias.toLocaleString()}
          </span>
          <span className={styles.subtext}>
            {conHistorial && !totalConPrediccion ? "Sin predicciones registradas"
              : `${porcentajeAnomalias}% ${conHistorial ? "de eventos con predicción registrada" : "según el ensemble IF + LSTM"}`}
          </span>
        </div>
      </div>

      {mostrarScorePromedio && (
        <div className={styles.card}>
          <div className={`${styles.iconWrapper} ${styles.iconStream}`}>
            <FaWaveSquare />
          </div>
          <div className={styles.info}>
            <span className={styles.label}>Score Combinado Promedio</span>
            <span className={styles.value} style={{ color: infoNivel(nivelDeScore(scorePromedio)).color }}>
              {scorePromedio}
            </span>
            <span className={styles.subtext}>Isolation Forest 40% + LSTM 60%</span>
          </div>
        </div>
      )}
    </div>
  );
}
