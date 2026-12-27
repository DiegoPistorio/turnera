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

-- Lunes a viernes de 10 a 19 y sábados de 10 a 14 (dia_semana: 1 = lunes ... 6 = sábado)
INSERT INTO horarios (profesional_id, dia_semana, hora_inicio, hora_fin)
SELECT p.id, d, '10:00', '19:00' FROM profesionales p CROSS JOIN generate_series(1, 5) AS d;
INSERT INTO horarios (profesional_id, dia_semana, hora_inicio, hora_fin)
SELECT p.id, 6, '10:00', '14:00' FROM profesionales p;
