'use client';

import { createContext, useContext } from 'react';

export interface SetupWarnings {
  noHours: boolean;
  noActiveStaff: boolean;
  noServices: boolean;
}

export const SetupWarningsContext = createContext<SetupWarnings>({
  noHours: false,
  noActiveStaff: false,
  noServices: false,
});

export function useSetupWarnings() {
  return useContext(SetupWarningsContext);
}
