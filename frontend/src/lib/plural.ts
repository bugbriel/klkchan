// Para las pantallas en español: «1 miembro», «2 miembros».
export const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
