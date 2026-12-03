-- Vincula cada gestión con una persona de rol JEFE ZONA.
-- Los nombres históricos que no tengan una coincidencia única quedan con ID NULL
-- para que puedan revisarse antes de hacer la columna obligatoria.

ALTER TABLE public.gestion
    ADD COLUMN IF NOT EXISTS id_solicitante_persona bigint;

WITH matches AS (
    SELECT
        g.id_gestion,
        MIN(p.id_persona) AS id_persona
    FROM public.gestion g
    JOIN public.persona p
      ON p.rol = 'JEFE ZONA'
     AND translate(lower(regexp_replace(btrim(concat_ws(
            ' ', p.nombres, p.primer_apellido, p.segundo_apellido
         )), '[[:space:]]+', ' ', 'g')), 'áéíóúüñ', 'aeiouun')
         = translate(lower(regexp_replace(btrim(g.nombre_solicitante), '[[:space:]]+', ' ', 'g')), 'áéíóúüñ', 'aeiouun')
    GROUP BY g.id_gestion
    HAVING COUNT(*) = 1
)
UPDATE public.gestion g
SET id_solicitante_persona = matches.id_persona
FROM matches
WHERE matches.id_gestion = g.id_gestion;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_gestion_solicitante_persona'
          AND conrelid = 'public.gestion'::regclass
    ) THEN
        ALTER TABLE public.gestion
            ADD CONSTRAINT fk_gestion_solicitante_persona
            FOREIGN KEY (id_solicitante_persona)
            REFERENCES public.persona (id_persona)
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- Revisa si quedan textos históricos sin coincidencia única.
SELECT nombre_solicitante, COUNT(*) AS gestiones
FROM public.gestion
WHERE id_solicitante_persona IS NULL
GROUP BY nombre_solicitante
ORDER BY nombre_solicitante;
