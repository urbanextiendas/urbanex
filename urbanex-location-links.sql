-- Urbanex Ecuador. The public catalog only exposes active, visible locations.
BEGIN;

CREATE TABLE IF NOT EXISTS urbanex_staging.business_location_links (
    business_id uuid PRIMARY KEY REFERENCES urbanex_staging.businesses(id) ON DELETE CASCADE,
    principal_id uuid NOT NULL REFERENCES urbanex_staging.businesses(id) ON DELETE CASCADE,
    location_label text CHECK (location_label IS NULL OR location_label = 'Sucursal'),
    CHECK (business_id <> principal_id)
);
ALTER TABLE urbanex_staging.business_location_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON urbanex_staging.business_location_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON urbanex_staging.business_location_links TO service_role;

CREATE OR REPLACE VIEW public.urbanex_public_location_groups AS
SELECT child.slug AS location_slug, principal.slug AS principal_slug,
       principal.name AS principal_name, link.location_label
FROM urbanex_staging.business_location_links link
JOIN public.urbanex_catalog_recovery child ON child.id = link.business_id
JOIN public.urbanex_catalog_recovery principal ON principal.id = link.principal_id
WHERE child.is_active IS TRUE AND principal.is_active IS TRUE;
GRANT SELECT ON public.urbanex_public_location_groups TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_business_registration(
    p_business jsonb, p_hours jsonb, p_products jsonb, p_documents jsonb
) RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'pg_catalog' AS $$
DECLARE
    saved jsonb;
    requested text := nullif(trim(p_business->>'location_principal_slug'),'');
    parent_id uuid;
    requested_label text := nullif(p_business->>'location_label','');
BEGIN
    IF requested IS NOT NULL THEN
        SELECT b.id INTO parent_id
        FROM urbanex_staging.businesses b
        JOIN public.urbanex_catalog_recovery visible ON visible.id=b.id
        WHERE b.slug=requested AND visible.is_active IS TRUE
          AND lower(trim(b.owner_email)) = lower(trim(p_business->>'owner_email'))
          AND NOT EXISTS (
              SELECT 1 FROM urbanex_staging.business_location_links l WHERE l.business_id=b.id
          );
        IF parent_id IS NULL THEN
            RAISE EXCEPTION 'El negocio principal debe estar activo y tener el mismo correo de propietario.';
        END IF;
        IF requested_label IS NOT NULL AND requested_label <> 'Sucursal' THEN
            RAISE EXCEPTION 'Etiqueta de ubicación inválida.';
        END IF;
    END IF;

    saved := urbanex_staging.submit_business_registration(p_business,p_hours,p_products,p_documents);
    UPDATE urbanex_staging.businesses
    SET province=nullif(trim(p_business->>'province'),''),
        business_type=coalesce(nullif(p_business->>'business_type',''),'products'),
        social_network=nullif(p_business->>'social_network',''),
        social_url=nullif(p_business->>'social_url',''),
        ruc=nullif(p_business->>'ruc','')
    WHERE id=(saved->>'business_id')::uuid;

    IF parent_id IS NOT NULL THEN
        INSERT INTO urbanex_staging.business_location_links(business_id,principal_id,location_label)
        VALUES ((saved->>'business_id')::uuid,parent_id,requested_label);
    END IF;
    RETURN saved;
END;
$$;

-- Confirmed existing group. Keep all location records and their original URLs.
INSERT INTO urbanex_staging.business_location_links(business_id,principal_id)
SELECT child.id, principal.id
FROM urbanex_staging.businesses child
JOIN urbanex_staging.businesses principal ON principal.slug='instituto-de-diseno-ross-futura'
WHERE child.slug IN ('instituto-de-diseno-ross-futura--quito','instituto-de-diseno-ross-futura-cuenca','intituto-de-diseno-ross-futura-saraguro')
ON CONFLICT (business_id) DO NOTHING;
COMMIT;

