# ha-cards (repo)

Tarjetas Lovelace propias para Home Assistant, instalables desde Marketplace
(antes HACS) como repositorio personalizado de tipo dashboard. Repo **público**.

## Qué hay
- Una tarjeta por fichero `.js` en la raíz, sin dependencias ni paso de build:
  Web Components con shadow DOM y variables de estilo de HA.
- `hacs.json`: manifiesto que lee Marketplace (nombre del fichero heredado).
- `README.md`: cada tarjeta, sus opciones y **los servicios de HA que llama**.

## Cómo se prueba
- `node --check <tarjeta>.js` (sintaxis).
- Aspecto y comportamiento con Playwright y un `hass` simulado (estados de
  ejemplo: reposo, imprimiendo, pausa, error, sin datos), en escritorio y en
  móvil (390 px), modo claro y oscuro. Las capturas no se suben al repo.
- La prueba final, en el HA real tras instalar la versión desde Marketplace.

## Cómo se trabaja
- Todo por PR desde una rama (`feat/…`, `fix/…`); nada directo en `main`.
- Cada versión: subir la constante de versión del `.js`, tag `vX.Y.Z` y release.
- Nada de datos de la casa (IPs, nombres de personas, tokens): las entidades se
  pasan por configuración; los valores por defecto, solo prefijos de entity_id.
- Una tarjeta solo llama a los servicios documentados en el README. Iniciar una
  impresión, solo a través del script validado de HA, nunca directo a la
  integración.
