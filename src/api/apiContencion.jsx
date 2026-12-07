import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "./apiRestMachine";

export const CLAVE_BLOQUEOS = "contencion_bloqueos";
export const CLAVE_HISTORIAL = "contencion_historial";

// No reintentar un 404: el usuario no existe y el reintento solo retrasa el aviso.
const reintentarSalvo404 = (intentos, error) => error?.response?.status !== 404 && intentos < 2;

// Quita los filtros vacíos para no enviarlos como "" al backend.
const sinVacios = (objeto) =>
  Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== "" && valor !== null && valor !== undefined));

export const useBuscarUsuarios = (busqueda) => useQuery({
  queryKey: ["contencion_cuentas", busqueda],
  queryFn: async () =>
    (await api.get("/contencion/cuentas", { params: sinVacios({ busqueda: busqueda?.trim(), limite: 50 }) })).data.usuarios,
  placeholderData: keepPreviousData,
});

export const useHistorialUsuario = (idUser) => useQuery({
  queryKey: [CLAVE_HISTORIAL, idUser],
  queryFn: async () => (await api.get(`/contencion/cuentas/${idUser}/historial`)).data,
  enabled: Boolean(idUser),
  retry: reintentarSalvo404,
});

export const useEventosUsuario = (idUser, filtros) => useQuery({
  queryKey: [CLAVE_HISTORIAL, idUser, "eventos", filtros],
  queryFn: async () =>
    (await api.get(`/contencion/cuentas/${idUser}/historial/eventos`, { params: sinVacios(filtros) })).data,
  enabled: Boolean(idUser),
  placeholderData: keepPreviousData,
  retry: reintentarSalvo404,
});

export const getUltimoBloqueoUsuarioAPI = async (idUser) =>
  (await api.get(`/contencion/cuentas/${idUser}/ultimo-bloqueo`)).data;

export const getInformeEventoAPI = async (idRegistro) =>
  (await api.get(`/contencion/eventos/${idRegistro}/informe`)).data;

export const useBloqueos = (estado = "activos") => useQuery({
  queryKey: [CLAVE_BLOQUEOS, estado],
  queryFn: async () => (await api.get("/contencion/bloqueos", { params: { estado } })).data.bloqueos,
  refetchInterval: 30_000,
});

export const useReporteBloqueo = (idBloqueo) => useQuery({
  queryKey: ["contencion_reporte", idBloqueo],
  queryFn: async () => (await api.get(`/contencion/bloqueos/${idBloqueo}/reporte`)).data,
  enabled: Boolean(idBloqueo),
});

export const useDesbloquearCuenta = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ idUser, justificacion }) =>
      (await api.post(`/contencion/cuentas/${idUser}/desbloquear`, { justificacion })).data,
    onSuccess: (bloqueo) => {
      queryClient.invalidateQueries({ queryKey: [CLAVE_BLOQUEOS] });
      queryClient.setQueryData(["contencion_reporte", bloqueo.id], (reporte) =>
        reporte ? { ...reporte, ...bloqueo, activo: false } : reporte,
      );
      queryClient.invalidateQueries({ queryKey: ["contencion_reporte", bloqueo.id] });
      queryClient.invalidateQueries({ queryKey: [CLAVE_HISTORIAL, String(bloqueo.id_user)] });
      queryClient.invalidateQueries({ queryKey: ["contencion_cuentas"] });
    },
  });
};
