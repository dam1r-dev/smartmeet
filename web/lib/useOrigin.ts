"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** window.location.origin без рассинхрона гидрации ("" на сервере). */
export function useOrigin(): string {
  return useSyncExternalStore(subscribe, () => window.location.origin, () => "");
}
