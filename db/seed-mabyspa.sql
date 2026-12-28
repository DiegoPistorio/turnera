-- Datos de prueba de Maby Spa (base local turnera_mabyspa): servicios, categorías, duraciones y precios de la
-- demo, y Mabe como única profesional. Provisorios hasta tener la ficha. Se carga con: npm run db:mabyspa
-- (el usuario admin se crea después con scripts/crear-admin.mjs, por el hash de la contraseña)
INSERT INTO servicios (categoria, nombre, descripcion, duracion_min, precio) VALUES
  ('Masajes',                 'Masaje descontracturante',             'Alivia tensiones, rigidez y estrés',              60, 25000),
  ('Masajes',                 'Masaje para deportistas',              'Recuperación muscular y prevención de lesiones',  60, 27000),
  ('Masajes',                 'Masaje reductor',                      'Modela y tonifica',                               45, 22000),
  ('Tratamientos corporales', 'Drenaje linfático',                    'Reduce la hinchazón y mejora la circulación',     60, 26000),
  ('Tratamientos corporales', 'Estética corporal',                    'Para modelar y mejorar la textura de la piel',    60, 28000),
  ('Faciales',                'Limpieza facial con punta de diamante', 'Exfoliación y renovación de la piel',            60, 24000),
  ('Pestañas',                'Extensiones de pestañas',              'Colocación completa',                            120, 35000),
  ('Pestañas',                'Service de pestañas',                  'Mantenimiento de las extensiones',                60, 20000);

INSERT INTO profesionales (nombre, color) VALUES ('Mabe', '#d4af6a');

-- Mabe hace todos los servicios
INSERT INTO profesional_servicios (profesional_id, servicio_id)
SELECT p.id, s.id FROM profesionales p CROSS JOIN servicios s;

-- Dos locales provisorios (sin dirección hasta tener la ficha), con los días de la demo:
-- Local 1 lunes, miércoles, viernes y sábado; Local 2 martes y jueves. De 10 a 19; el sábado, de 10 a 14.
INSERT INTO locales (nombre, direccion) VALUES ('Local 1', ''), ('Local 2', '');

INSERT INTO horarios (profesional_id, dia_semana, hora_inicio, hora_fin, local_id)
SELECT p.id, d.dia, '10:00', d.fin, l.id
FROM profesionales p
CROSS JOIN (VALUES (1, '19:00'::time, 'Local 1'), (2, '19:00', 'Local 2'), (3, '19:00', 'Local 1'),
                   (4, '19:00', 'Local 2'), (5, '19:00', 'Local 1'), (6, '14:00', 'Local 1')) AS d(dia, fin, local)
JOIN locales l ON l.nombre = d.local;

-- 15 minutos entre turnos, y la seña de la demo prendida (la fila de ajustes la crea schema.sql).
-- En producción la seña arranca apagada (default de la migración 006) hasta que se vincule Mercado Pago.
UPDATE ajustes SET margen_min = 15, sena_activa = true, sena_monto = 5000 WHERE id = 1;
