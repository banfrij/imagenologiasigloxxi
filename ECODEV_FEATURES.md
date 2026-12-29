# 🔐 Panel ECODEV - Gestor de Datos Archivados

## Descripción

El Panel ECODEV es una sección especial y restringida diseñada exclusivamente para el usuario **ECODEV** con el propósito de **reducir la carga de Firestore** mediante la exportación y archivado de datos históricos.

**Problema**: Tu cuota de Firestore está al 100% (73K reads de 50K/día)
**Solución**: Exportar datos antiguos a una Firebase secundaria

## Características

### 1. **Exportación por Mes**
- Visualiza todos los meses con datos disponibles
- Selecciona el mes específico que deseas exportar
- Muestra el conteo de registros por mes

### 2. **Formatos de Exportación**
- **📄 JSON**: Formato estándar para transferencias de datos
- **📊 CSV/Tabla**: Compatible con Excel y Google Sheets
- **📑 PDF**: Reporte imprimible con tabla formateada

### 3. **Datos Incluidos**
Cada registro incluye:
- **Nombre**: Nombre del paciente
- **Fecha**: Fecha de la cita (DD/MM/YYYY)
- **Estudio**: Tipo de estudio/técnica realizada

### 4. **Vista Previa**
- Visualiza hasta 10 registros antes de exportar
- Verifica que los datos sean correctos
- Total de registros mostrados

## Acceso

Solo usuarios con:
- Email: `ecodev@xuegadev.dev`
- O displayName: `ECODEV`

Aparecerá automáticamente en la sección inferior del Home Screen.

## Flujo de Uso Recomendado

### Paso 1: Exportar Datos
```
1. Ve al Home
2. Desplázate hasta "Panel ECODEV - Gestión de Datos"
3. Selecciona el mes a exportar
4. Elige el formato (JSON recomendado)
5. Descarga el archivo
```

### Paso 2: Transferir a Firebase Secundaria
```
1. Accede a tu Firebase secundaria
2. Crea una colección "archived_appointments"
3. Importa los datos JSON
4. Verifica que están completos
```

### Paso 3: Eliminar de Firestore Principal
```
1. Desde la consola de Firebase:
   - Selecciona la colección "appointments"
   - Filtra por fecha
   - Elimina los registros exportados
2. Monitorea que tu cuota baje
```

## Estructura de Datos JSON

```json
[
  {
    "nombre": "Juan Pérez",
    "fecha": "28/12/2026",
    "estudio": "RM Columna"
  },
  {
    "nombre": "María García",
    "fecha": "27/12/2026",
    "estudio": "TC Craneal"
  }
]
```

## Dependencias

El componente usa:
- `pdf-lib`: Para generar PDFs (instalar si no está)

```bash
npm install pdf-lib
```

## Archivos Modificados

```
src/components/EcodevDataExport.tsx  (NUEVO)
src/screens/HomeScreen.tsx           (MODIFICADO)
```

## Próximos Pasos

1. ✅ Crear cuenta ECODEV en Firebase Auth
2. ✅ Configurar email: `ecodev@imagenologiasigloxxi.com`
3. ✅ Crear Firebase secundaria para datos archivados
4. ✅ Documentar proceso de migración de datos
5. ✅ Configurar reglas de Firestore para acceso optimizado

## Monitoreo

Después de implementar:
- Verifica la cuota diaria en Firebase Console
- Registra el antes/después de lecturas
- Documenta el volumen archivado

## Seguridad

⚠️ **Importante**:
- Manten copias de seguridad de los datos exportados
- Verifica antes de eliminar de la base de datos principal
- Usa una Firebase separada con reglas de seguridad propias
- Considera encriptación de datos sensibles antes de transferir
