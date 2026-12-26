import { createContext, useContext } from 'react';

export const Desk = createContext(false);
export const useMedia = (): boolean => useContext(Desk);
export const useDesk = (): boolean => useContext(Desk);
