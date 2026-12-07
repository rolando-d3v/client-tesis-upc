import { configureStore } from "@reduxjs/toolkit";


import usuarioAuthSlice from "./slice/usuarioAuthSlice";
import settingAppSlice from "./slice/settingAppSlice";
import filtroFechasSlice from "./slice/filtroFechasSlice";



export const store = configureStore({
  reducer: {
    SETTING_APP: settingAppSlice,
    USER_AUTH: usuarioAuthSlice,
    FILTRO_FECHAS: filtroFechasSlice,
  }

});

