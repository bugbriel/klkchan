export type Policy = { title: string; version: string; updated: string; sections: { id: string; title: string; text: string }[] };

// Textos preliminares centralizados, pendientes de revisión y aprobación.
export const policies: Record<"rules" | "privacy" | "terms", Policy> = {
  rules: { title: "Reglas de KLKCHAN", version: "0.1", updated: "2026-12-21", sections: [
    { id: "convivencia", title: "Convivencia", text: "Participa con respeto. Debate las ideas sin recurrir al acoso, las amenazas o la intimidación." },
    { id: "contenido", title: "Contenido y comunidades", text: "Publica contenido pertinente a cada comunidad y respeta sus reglas adicionales. No publiques información privada de otras personas sin su autorización." },
    { id: "reportes", title: "Reportes y moderación", text: "Usa las herramientas de reporte cuando encuentres contenido que pueda incumplir las reglas. El equipo podrá revisar los reportes y tomar medidas proporcionadas." },
  ] },
  privacy: { title: "Política de privacidad", version: "0.5", updated: "2026-12-31", sections: [
    { id: "informacion", title: "Información que compartes", text: "Al usar KLKCHAN puedes proporcionar información de cuenta y contenido como publicaciones y comentarios. Evita compartir datos sensibles que no quieras hacer públicos." },
    { id: "lectura", title: "Recomendaciones y tiempo de lectura", text: "Si activas las recomendaciones de la pestaña Para ti, guardamos cuánto tiempo aparece en tu pantalla cada publicación mientras usas la plataforma, asociado a tu cuenta. Se usa solo para ordenar esa pestaña. No se guarda nada de esto si no las activas. Desde la misma pestaña puedes desactivarlas o borrar el historial guardado." },
    { id: "mensajes", title: "Mensajes privados", text: "Los mensajes privados se guardan en nuestros servidores y en la aplicación solo los ven quien los envía y quien los recibe. No tienen cifrado de extremo a extremo, así que no envíes contraseñas ni datos sensibles. Puedes bloquear a una persona para que no te escriba; los mensajes enviados solo se borran al eliminar tu cuenta." },
    { id: "traduccion", title: "Traducción automática", text: "Cuando la traducción automática está activada, el texto de publicaciones y comentarios se envía a un servicio externo (DeepL) para traducirlo. Los mensajes privados no se traducen ni se envían a ese servicio." },
    { id: "proveedores", title: "Entrar con Google o Facebook", text: "Si eliges entrar con Google o Facebook, ese servicio nos confirma quién eres y nos entrega un identificador de tu cuenta y tu correo. No recibimos tu contraseña ni publicamos nada en tu nombre. El nombre de usuario que se ve en KLKCHAN lo eliges tú. Puedes desconectar el servicio desde Ajustes, en Cuenta, si tienes otra forma de entrar." },
    { id: "uso", title: "Uso de la información", text: "La información puede utilizarse para ofrecer las funciones de la plataforma, mantener la seguridad y atender solicitudes de soporte. Los detalles y plazos están pendientes de revisión." },
    { id: "borrar-datos", title: "Cómo borrar tu cuenta y tus datos", text: "Entra, abre Ajustes, ve a Cuenta y elige «Eliminar mi cuenta». Se borran tu correo, tu nombre de usuario, tu perfil y foto, las cuentas de Google o Facebook conectadas, tus comunidades, publicaciones guardadas, historial de lectura, avisos y los mensajes que enviaste. Tus publicaciones y comentarios se quedan sin tu nombre, como «usuario eliminado»; si quieres quitarlos, bórralos antes de eliminar la cuenta. Guardamos una huella cifrada del nombre que tenías para que nadie más lo use, y los registros de moderación. No se puede deshacer." },
    { id: "opciones", title: "Tus opciones", text: "La versión definitiva explicará las opciones disponibles para consultar, corregir o eliminar información y cómo contactar al equipo." },
  ] },
  terms: { title: "Acuerdo del usuario", version: "0.1", updated: "2026-12-21", sections: [
    { id: "uso", title: "Uso de la plataforma", text: "KLKCHAN es un espacio para participar en comunidades. Al utilizar sus funciones, respeta a las demás personas y las reglas aplicables a cada comunidad." },
    { id: "cuenta", title: "Tu cuenta y contenido", text: "Eres responsable de cuidar el acceso a tu cuenta y de revisar lo que compartes. Las publicaciones pueden ser visibles para otras personas según las funciones de la plataforma." },
    { id: "cambios", title: "Cambios y revisión", text: "Este texto es una propuesta inicial. La versión definitiva describirá las condiciones de uso, los cambios y los mecanismos de contacto después de su revisión." },
  ] },
};
