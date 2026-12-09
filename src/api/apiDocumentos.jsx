import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "./apiRestMachine";

export const CLAVE_DOCUMENTOS_CIFRADOS = "documentos_cifrados";

// Copias cifradas (AES-256-GCM) que el servidor guardó al detectar un evento crítico sobre ese documento.
// Devuelve solo metadatos: el contenido se pide aparte y solo lo entrega el servidor a un administrador.
export const getDocumentosCifradosAPI = async (idUser, idDocumento) =>
  (await api.get("/documentos/cifrados", { params: { id_user: idUser, id_documento: idDocumento } })).data;

export const useDocumentosCifrados = (idUser, idDocumento) =>
  useQuery({
    queryKey: [CLAVE_DOCUMENTOS_CIFRADOS, idUser, idDocumento],
    queryFn: () => getDocumentosCifradosAPI(idUser, idDocumento),
    enabled: idUser != null && idDocumento != null,
    staleTime: 1000 * 30, // un incidente en vivo puede generar nuevas copias
    retry: false,
  });

// PDF original descifrado por el servidor, como Blob. No se cachea: cada apertura queda auditada.
export const getPdfDocumentoCifradoAPI = async (idCifrado) =>
  (await api.get(`/documentos/cifrados/${idCifrado}/pdf`, { responseType: "blob" })).data;

// Copia cifrada que el servidor creó para un evento crítico concreto (la que origina un informe forense).
export const getCopiaCifradaEventoAPI = async (idRegistro) =>
  (await api.get(`/documentos/cifrados/evento/${idRegistro}`)).data;

export const useCopiaCifradaEvento = (idRegistro) =>
  useQuery({
    queryKey: [CLAVE_DOCUMENTOS_CIFRADOS, "evento", idRegistro],
    queryFn: () => getCopiaCifradaEventoAPI(idRegistro),
    enabled: idRegistro != null,
    staleTime: 1000 * 30,
    retry: false,
  });

const MENSAJES_ERROR = {
  403: "Solo un administrador puede ver el documento original.",
  404: "El archivo cifrado ya no está en el servidor.",
  409: "La copia cifrada no superó la verificación de integridad.",
  503: "El descifrado no está configurado en el servidor.",
};

// Pide el PDF al servidor (que lo descifra en memoria y audita el acceso) y lo abre en otra pestaña.
export const useAbrirPdfOriginal = () => {
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState("");

  const abrir = async (copia) => {
    if (!copia || abriendo) return;
    setAbriendo(true);
    setError("");
    try {
      const pdf = await getPdfDocumentoCifradoAPI(copia.id);
      const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
      // Si el navegador bloquea la pestaña nueva (se abre tras una espera), se ofrece la descarga.
      if (!window.open(url, "_blank")) {
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `documento-${copia.id_documento ?? "original"}.pdf`;
        enlace.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(MENSAJES_ERROR[e?.response?.status] ?? "No se pudo abrir el documento original.");
    } finally {
      setAbriendo(false);
    }
  };

  return { abrir, abriendo, error };
};
