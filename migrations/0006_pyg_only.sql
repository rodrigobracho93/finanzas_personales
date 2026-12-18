-- La app pasa a trabajar solo en guaraníes paraguayos (PYG).
-- Los presupuestos existentes se marcan en Gs y se desactiva el tipo de cambio.
UPDATE budget
SET data = json_set(data, '$.baseCurrency', 'PYG', '$.exchangeRate', 1, '$.exchangeAuto', json('false'))
WHERE json_extract(data, '$.baseCurrency') IS NULL OR json_extract(data, '$.baseCurrency') <> 'PYG';
