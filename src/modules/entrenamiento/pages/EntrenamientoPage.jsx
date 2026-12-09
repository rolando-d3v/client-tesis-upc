import { useIsMutating } from "@tanstack/react-query";
import { FaBrain } from "react-icons/fa6";
import { useEstadoEvaluacion } from "../../../api/apiEvaluacion";
import EvaluacionModelo from "../componentes/evaluacion_modelo/EvaluacionModelo";
import ModelosEntrenados from "../componentes/modelos_entrenados/ModelosEntrenados";
import styles from "./EntrenamientoPage.module.css";

export default function EntrenamientoPage() {
  const estado = useEstadoEvaluacion();
  const ocupado = useIsMutating({ mutationKey: ["evaluacion_eventos"] }) > 0;
  const modelo = estado.data?.modelos?.find((m) => m.dominio === "eventos");
  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}><FaBrain /> Entrenamiento de eventos</h1>
          <p className={styles.subtitle}>
            Isolation Forest 0.40 + LSTM Autoencoder 0.60 (Top-{modelo?.entrenamiento?.lstm_autoencoder?.top_k_features ?? 5}) · capa puntual depurada · doble umbral operativo
          </p>
        </div>
      </div>
      <ModelosEntrenados modelo={modelo} />
      <EvaluacionModelo ocupado={ocupado} />
    </div>
  );
}
