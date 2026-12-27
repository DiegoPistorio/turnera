// Datos del negocio. Cambiando esto (y los colores en globals.css) se adapta la app a otro cliente.
export const NEGOCIO = {
  nombre: "The King Black Barber",
  // Nombres cortos de las dos apps instalables (se ven debajo del ícono: hasta unos 12 caracteres)
  nombreApp: { cliente: "King Black", panel: "KB Panel" },
  logo: "/logo.png",
  // Estilo visual base. "barberia" suma detalles propios del rubro, como las franjas del poste en la reserva.
  estilo: "barberia" as "barberia" | "salon" | "estudio",
  zonaHoraria: "America/Argentina/Buenos_Aires",
  diasVisibles: 14, // cuántos días hacia adelante se puede reservar
  // Horario de atención fijo. Cada profesional elige qué días trabaja dentro de este horario.
  horario: { apertura: "10:00", cierre: "20:00" },
  diasAtencion: [1, 2, 3, 4, 5, 6], // 0 = domingo ... 6 = sábado
  // Seña por Mercado Pago al reservar desde la web (los turnos cargados en el panel no la piden).
  // Monto y plazo de cancelación son provisorios: los define el negocio.
  sena: {
    monto: 1000,
    minutosParaPagar: 15, // si no se paga en este plazo, el turno vence y libera el horario
    horasMinimasCancelacion: 2, // el cliente puede cancelar hasta esta cantidad de horas antes (la seña no se devuelve)
  },
  // Cuando el negocio propone otro horario, el cliente tiene este plazo para responder (y siempre
  // hasta `horasMinimasCancelacion` antes del horario propuesto). Si no responde, se cancela y se devuelve la seña.
  reprogramacion: {
    horasParaResponder: 48,
  },
};
