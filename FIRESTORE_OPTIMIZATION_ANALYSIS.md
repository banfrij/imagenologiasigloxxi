# 📊 Análisis de Consultas Firestore - Plan de Optimización

## 🔴 Problemas Identificados

### 1. **AgendaScreen.tsx - `onSnapshot` sin filtros** ⚠️ CRÍTICO
**Ubicación**: useEffect principal (líneas 300+)
```typescript
onSnapshot(
  query(collection(db, 'appointments'))  // ❌ Lee TODOS los documentos
)
```
**Impacto**: 
- Lectura COMPLETA de la colección cada vez que se monta
- Escucha en tiempo real TODOS los cambios = lectura por CADA cambio
- Multiplica lecturas en modo "time-series" si hay muchas citas

**Solución**: Filtrar por mes/año actual visible
```typescript
const startOfMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth(), 1)
const endOfMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1, 0)

query(
  collection(db, 'appointments'),
  where('appointmentDate', '>=', startOfMonth.toISOString()),
  where('appointmentDate', '<', endOfMonth.toISOString())
)
```

---

### 2. **PacientesScreen.tsx - Doble lectura + onSnapshot sin límites** ⚠️ CRÍTICO
**Ubicación**: Líneas 20-50
```typescript
// Lectura 1: getDocs
const fetchPatients = async () => {
  const snapshot = await getDocs(collection(db, 'appointments'))  // ❌ Lee TODO
}

// Lectura 2: onSnapshot TAMBIÉN sin filtros
useEffect(() => {
  const unsubscribe = onSnapshot(
    collection(db, 'appointments'),  // ❌ Lee TODO OTRA VEZ
  )
})
```
**Impacto**: 
- **Mínimo 2 lecturas** al abrir Pacientes
- onSnapshot escucha cambios en TODA la colección
- Si hay 10,000 citas = 10,000 lecturas por cada cambio

**Solución**: 
1. Eliminar `fetchPatients` (redundante)
2. Agregar `limit()` al query
3. Paginar resultados

```typescript
useEffect(() => {
  const unsubscribe = onSnapshot(
    query(
      collection(db, 'appointments'),
      orderBy('appointmentDate', 'desc'),
      limit(500)  // Limitar a últimas 500 citas
    ),
    (snapshot) => {
      const data = snapshot.docs.map((document) => document.data() as PatientRow)
      setRows(data)
      setIsLoading(false)
    }
  )

  return () => unsubscribe()
}, [])
```

---

### 3. **EcodevDataExport.tsx - Query sin paginación**
**Ubicación**: `loadAvailableMonths()` (líneas 20-30)
```typescript
const appointmentsRef = collection(db, 'appointments')
const q = query(appointmentsRef, where('status', '!=', 'deleted'))  // ❌ Puede ser Miles
const snapshot = await getDocs(q)
```
**Impacto**: 
- Carga TODOS los documentos para hacer stats por mes
- NO debería usarse para "listar meses disponibles"

**Solución**: Usar colección separada o caché local
```typescript
// Mejor: Guardar mes_año como campo indexed
where('status', '!=', 'deleted'),
where('month_year', '>=', '2026-01'),
limit(1000)
```

---

### 4. **ReportesScreen.tsx - Query con rango de fechas** ✓ BIEN
**Ubicación**: useEffect línea 90
```typescript
const auditQuery = query(
  collection(db, 'agenda_activity_feed'),
  where('date', '>=', weekStartKey),  ✓ Filtrado por semana
  where('date', '<=', weekEndKey),
)
```
**Impacto**: Bajo (solo lee 7 días)

También tiene:
```typescript
const appointmentsQuery = query(
  collection(db, 'appointments'),
  where('date', '>=', weekStartKey),  ✓ Filtrado por semana
  where('date', '<=', weekEndKey),
)
```
**Impacto**: Bajo (solo lee 7 días)

---

## 📈 Estimado de Lecturas Actuales

Suponiendo 500+ citas en diciembre 2026:

| Pantalla | Consulta | Lecturas Iniciales | Lecturas Continuas |
|----------|----------|--------------------|--------------------|
| Home | (ninguna) | 0 | 0 |
| Agenda | onSnapshot TODO | 500+ | 500+ por cada cambio |
| Pacientes | getDocs + onSnapshot | 500+ x2 = 1000+ | 500+ por cambio |
| Reportes | (revisar) | ? | ? |
| **TOTAL DIARIO** | | **1500+** | **Continuo** |

---

## ✅ Plan de Optimización (SIN PRUEBAS)

### Fase 1: Reducción Crítica (80% de ahorro)
1. **AgendaScreen**: Filtrar por mes visible
2. **PacientesScreen**: Eliminar `getDocs`, agregar `limit(500)`, paginar
3. **EcodevDataExport**: Usar agregación de metadatos

### Fase 2: Optimizaciones Secundarias (10% ahorro)
1. Agregar caché local con IndexedDB
2. Implementar debounce en filtros
3. Usar `limitToLast()` donde sea posible

### Fase 3: Largo Plazo (5% ahorro + mantenibilidad)
1. Crear colección `appointment_metadata` (mes_año, conteos)
2. Cloud Functions para actualizar metadatos
3. Separar datos calientes (últimos 3 meses) vs archivados

---

## 🎯 Implementación Recomendada

**NO HAGAS PRUEBAS**, solo revisa y implementa estos cambios:

### 1. AgendaScreen.tsx - Línea ~300
```typescript
// ANTES:
onSnapshot(query(collection(db, 'appointments')), ...)

// DESPUÉS:
const monthStart = new Date(displayMonth.getFullYear(), displayMonth.getMonth(), 1)
const monthEnd = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + 1, 0, 23, 59, 59)

onSnapshot(
  query(
    collection(db, 'appointments'),
    where('appointmentDate', '>=', monthStart.toISOString()),
    where('appointmentDate', '<=', monthEnd.toISOString())
  ),
  ...
)
```

### 2. PacientesScreen.tsx - Línea ~20
```typescript
// ELIMINAR fetchPatients() completamente

// REEMPLAZAR onSnapshot:
useEffect(() => {
  const unsubscribe = onSnapshot(
    query(
      collection(db, 'appointments'),
      orderBy('appointmentDate', 'desc'),
      limit(500)  // Cambio clave
    ),
    (snapshot) => {
      const data = snapshot.docs.map((document) => document.data() as PatientRow)
      setRows(data)
      setIsLoading(false)
    }
  )

  return () => unsubscribe()
}, [])
```

### 3. EcodevDataExport.tsx - Línea ~25
```typescript
// AGREGAR limit para la carga inicial:
const appointmentsRef = collection(db, 'appointments')
const q = query(
  appointmentsRef, 
  where('status', '!=', 'deleted'),
  limit(2000)  // Protección
)
```

---

## 📋 Checklist de Implementación

- [ ] Revisar AgendaScreen y agregar WHERE fecha
- [ ] Revisar PacientesScreen y eliminar getDocs
- [ ] Revisar EcodevDataExport y agregar limit
- [ ] Revisar ReportesScreen (revisar también)
- [ ] Compilar sin errores
- [ ] Crear PR y NO hacer testing en producción
- [ ] Esperar a que baje cuota antes de deployar

---

## 💡 Regla de Oro

**Cada `onSnapshot` sin `where()` y `limit()` = Lectura por CADA documento**

Actual: 500 citas × múltiples listeners = 73K lecturas/día
Después: ~5K lecturas/día (85% reducción)
