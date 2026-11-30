# Portafolio-Juan - Guía para Agentes

## Comandos de Build y Desarrollo

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Inicia servidor de desarrollo (Vite) |
| `npm run build` | Build de producción (genera /dist) |
| `npm run lint` | Ejecuta ESLint en todo el proyecto |
| `npm run lint -- --fix` | Ejecuta ESLint con autofix |
| `npm run preview` | Preview del build localmente |
| `npm run predeploy && npm run deploy` | Despliega a GitHub Pages (branch gh-pages) |

**Nota:** No hay framework de tests configurado actualmente.

## Convenciones de Código

### Archivos y Nombres
- **Componentes React**: `PascalCase` (`Header.jsx`, `FeedbackForm.jsx`)
- **Utilidades/hooks**: `camelCase` con prefijo `use` 
- **Archivos de datos**: `camelCase` (`translations.js`, `socials.jsx`)
- **CSS**: `camelCase` (`global.css`, `components.css`)
- **Contextos**: `PascalCase` con sufijo `Context` (`LanguageContext.jsx`)

### Orden de Imports
```javascript
// 1. React core → 2. Bibliotecas de terceros (alfabético) → 
// 3. Componentes/pages locales → 4. Contextos locales → 
// 5. Datos/traducciones → 6. Estilos
```

### Patrones de Componentes
```jsx
const Header = () => {
  const { language } = useLanguage();
  return (
    <motion.header ...>
      {/* contenido */}
    </motion.header>
  );
};
export default Header;

export { db };  // Named exports para utilidades
export default Home;  // Default export para pages
```

### Manejo de Errores
```jsx
// ✅ try-catch-finally para operaciones async
const handleSubmit = async (e) => {
  e.preventDefault();
  setLoading(true);
  try {
    await someAsyncOperation();
    setSuccess(true);
  } catch (error) {
    console.error("Error:", error);
    alert(t.errorMessage);
  } finally {
    setLoading(false);
  }
};

// ✅ Validación previa
if (!rating) { alert("Selecciona una calificación"); return; }
```

### Rendering Condicional
```jsx
// ✅ Usar AnimatePresence para transiciones
<AnimatePresence mode="wait">
  {submitted ? (
    <motion.div key="success" ...>...</motion.div>
  ) : (
    <motion.form key="form" ...>...</motion.form>
  )}
</AnimatePresence>
```

## Reglas ESLint Activas
- `no-unused-vars`: Error, excepto variables con patrón `^[A-Z_]`
- `react-hooks/set-state-in-effect`: Off
- Extiende: `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`
- Ignora: `dist/`, `src/dataconnect-generated/`

## Estructura del Proyecto
```
src/
├── components/     # Componentes reutilizables
├── context/         # React Context (LanguageContext, etc.)
├── data/            # Datos estáticos y traducciones
├── pages/           # Componentes de página (Home.jsx)
├── styles/          # CSS por componente
├── coments/         # Firebase config (nombre histórico - typo)
├── dataconnect-generated/  # Firebase generated code
├── game/            # Portafolio en modo juego (Three.js), cargado con lazy()
│   ├── Game.jsx     # Canvas + Physics + capa de UI
│   ├── config/      # islandShape.js (contorno, foso, carreteras), zones.js (6 secciones), cityLayout.js (contenido con semilla), collisionGroups.js
│   ├── store/       # useGameStore (zustand, estado de UI) + gameRefs (estado mutable por frame)
│   ├── buildings/   # Edificios con formas (archetypes.js) y sus rupturas (breaks/)
│   ├── showroom/    # Sala de muestras de edificios (?showroom)
│   ├── car/ camera/ world/ effects/   # Escena 3D
│   └── ui/          # HUD, panel de zona, minimapa, joystick, intro
├── App.jsx          # Elige modo juego o clásico (#classic, localStorage, sin WebGL → clásico)
└── main.jsx         # ReactDOM render
public/
├── Juan Manuel Calderon.pdf   # CV descargable (Header, HUD y panel de zona)
└── icon.svg
```

## Archivos de public/

- Usar variable `BASE_PATH` para rutas a archivos de `public/`:
```javascript
const BASE_PATH = import.meta.env.DEV ? "" : "/Portafolio-Juan";
href={`${BASE_PATH}/Juan Manuel Calderon.pdf`}
```

## Firebase y Datos
- Credenciales en `src/coments/firebase.js` - **no exponer en repos públicos**
- Usar named export: `export { db }`
- Usar `serverTimestamp()` para fechas en Firestore

## Tailwind CSS
El proyecto usa **Tailwind CSS v4** con el plugin Vite:
```jsx
// ✅ Estilos con Tailwind
<div className="flex items-center justify-between">

// ✅ Combinar con CSS custom
<motion.div className="header-band" whileHover={{ scale: 1.05 }}>
```

## Modo juego (Three.js)
- Stack: `@react-three/fiber` + `@react-three/drei` + `@react-three/rapier` (física) + `@react-three/postprocessing` (bloom) + `zustand`
- Modelos low-poly generados en código (sin GLTF). Fuente 3D local: `game/config/fonts.js` (Orbitron `.woff`)
- El mapa es una isla con 6 secciones unidas por una carretera curva (Inicio, MegaGuay, Skills, Freelance, Educación, Contacto). Se diseña en coordenadas de pantalla (u derecha, v abajo) que `toWorld` pasa al mundo, para que la vista isométrica coincida con el diseño
- Para mover una sección: `SECTION_SCREEN` en `game/config/islandShape.js` (debe quedar a ~12 de la carretera; los puntos de control de la carretera están en `ROAD_DEFS`). Para cambiar su panel o icono: `game/config/zones.js`
- `islandShape.js` también da `groundHeight`, `isDryLand`, `isWater`, `nearestOnRoads`: úsalos para colocar cosas en tierra firme
- El coche flota: no tiene gravedad ni choca con el suelo; `car/Car.jsx` fija su altura con `floorHeight` (`islandShape.js`) y su collider va separado del suelo. Así no se engancha en las aristas del trimesh
- Choques fuertes: `crashAt(x, z, other)` (árboles, palmeras, farolas con `crash: true` en `propModels.js`) en `store/useGameStore.js` mira la velocidad del coche hacia el obstáculo; desde `CRASH_SPEED` (14) llenan `gameRefs.crash` y `car/Car.jsx` lanza el coche hacia atrás en un vuelo sin control con voltereta. Más lento: el árbol frena y la farola solo cae. Los edificios no lanzan el coche: se rompen y el coche los atraviesa. Para lanzar el coche desde otro sitio: `throwCar(nx, nz, power)`; para un trompo sin control: `spinCar(nx, nz, speed)` (`gameRefs.spin`, lo maneja `Car.jsx`). Con turbo y rápido, los árboles y palmeras de ambas islas se tumban en vez de lanzar el coche (`world/props/useTreeFall.js`: apaga el collider del árbol, lo hace caer y lo levanta a los 9 s)
- Misión del portal (`config/quest.js`, `quest/`, `ui/QuestHud.jsx`): 5 piezas (`PIECES`, con haz de luz y sensor) repartidas por el mapa; `cityLayout.js` quita lo que caiga encima. La micro isla (`MICRO_*`, meseta y escalera `PLATEAU_*` en `islandShape.js`) está al final del muelle y tiene el arco (`quest/Portal.jsx`). Estados de `portal` en el store: `off` → `installed` (piezas puestas) → `charging` (5 anillos bajo el agua, `TIDE_RINGS`, en `CHARGE_TIME` s) → `charged` → `on` (cruzar el arco a ≥ `IGNITE_SPEED`, con turbo). La lógica está en `quest/questLogic.js`. El progreso no se guarda
- Isla de los dinosaurios (al otro lado del portal): forma, sendero, lugares y contenido con semilla en `config/dinoIsland.js` (lejos del mapa, en `DINO_CENTER`; `DINO_SCALE` agranda el diseño; `dinoGround`/`dinoFloor` dan la altura, con la fosa del kraken en el mar). Escena en `dino/DinoIsland.jsx` (terreno con trimesh, mar, volcán, plantas con `crashAt`, nido, portal de vuelta). `area` del store ("island" | "dino") oculta la otra isla, cambia el color de las 3 luces (`AreaLights` en `world/City.jsx`, sin añadir luces), el cielo y niebla (`DINO_SKY`) y el minimapa. El portal de vuelta deja el coche en `ISLAND_RETURN`
- Dinosaurios (`dino/`, lógica común en `dinoLogic.js`, modelos en `dinoModels.jsx` con props `*Ref` para las articulaciones; solo actúan con `area === "dino"`): T-Rex (patrulla el sendero con patas de tres tramos, persigue 3 s a 23 u/s y si muerde `biteCar()` suelta chispas, `car/Sparks.jsx` con `gameRefs.sparks`, y lanza el coche con `throwCar`), triceratops (golpe tipo alien con `knock`; al levantarse carga y lanza el coche con `throwCar`), velociraptores (esquivan el coche sin turbo, golpe tipo alien, y con `gameRefs.boost` corren en formación junto al coche), anquilosaurio (collider sólido; un choque rápido da `spinCar`) pteranodones (ambientales, a veces bajan en picada sobre el coche) y kraken (`dino/Kraken.jsx`, en la fosa `KRAKEN`: si el coche nada a su alcance un tentáculo lo persigue a 15 u/s; si lo atrapa, `gameRefs.kraken` y `Car.jsx` lo hunden a la fosa y reaparece en la playa)
- Mar de la isla de los dinosaurios: `dinoSea` en `config/dinoIsland.js` (con semilla) y `dino/DinoSea.jsx` (rocas, esponjas, abanicos, algas gigantes, peces, amonites, plesiosaurios y luces de la fosa). Sin física
- Altura del coche: `car/rideHeight.js` (isla de los dinosaurios, muelle, suelo de ambas islas y `SUB_DEPTH` bajo el agua)
- Agua alrededor (y en el foso de Skills): el coche pasa a modo submarino (sigue el fondo hasta y = -1.9, más lento) y deja burbujas o espuma (`car/Bubbles.jsx`); salpica al entrar y salir (`car/Splash.jsx`). `gameRefs.water` indica si está en el agua o sumergido
- Cruces de carreteras: extremos de carreteras abiertas sobre otra (`JUNCTIONS` en `world/Ground.jsx`); ahí se cortan las marcas y se ponen pasos de cebra en cada brazo
- Mar: `config/seaLayout.js` (contenido con semilla), `world/SeaFloor.jsx` (arena del fondo, rocas, corales neón, algas con corriente) y `world/SeaLife.jsx` (bancos de peces, medusas, mantas y delfines que saltan). Sin física: el submarino pasa entre ellos
- Texturas de suelo y árboles dibujadas en canvas: `world/groundTextures.js` (UV en coordenadas de mundo con `setWorldUV`)
- Aliens: `mode` "road" (siguen `city.paths`), "plaza", "rest" (tumbados en una toalla de la playa); `kind: "critter"` usa `world/critterModel.jsx`
- Carteles neón: diseños dibujados en canvas en `world/billboardTextures.js`
- El contenido de los paneles reutiliza los componentes del modo clásico (`About`, `Experience` con `only`, `Skills`, `Education`, `FeedbackForm`, `Footer`)
- Contenido del CV: solo lo que está en el CV actual (`public/Juan Manuel Calderon.pdf`), en `data/translations.js` (es/en), más la Universidad Militar Nueva Granada en educación (pedida aparte, no está en el PDF). Sin sección de proyectos
- No leer ni escribir estado por frame con `useState`: usar `gameRefs` (store) y refs
- `?debug` en la URL: colliders visibles, FPS y `window.__game`
- `?showroom` en la URL: sala de muestras con las 7 formas de edificio en 3 alturas y las 4 rupturas (fragmentos, vuelco, derrumbe, desintegración). Con `?showroom&debug`, `window.__physics` mide el coste de la física
- Edificios con forma: `buildings/archetypes.js` describe cada forma como piezas físicas (rol, collider, material); `BreakableBuilding` las fusiona para el edificio intacto y las suelta al romperse
- Formas de la ciudad: `ARCHETYPES` en `config/cityLayout.js` (lista por distrito, aparte para torres; `SECTION_DISTRICT` asigna un distrito a cada sección) y `BREAK_OVERRIDES` para cambiar la ruptura de una forma. `world/Building.jsx` solo tiene la lógica de choque con el coche. En calidad baja todos los edificios usan la desintegración (sin física)
- Materiales transparentes con `side: DoubleSide`: añadir siempre `forceSinglePass`. Sin eso three.js dibuja dos pasadas y recalcula el programa del shader en cada draw (hundía el FPS con muchos escombros)
- Modo clásico: `#classic` en la URL. Sin WebGL se usa siempre el clásico
- Las utilidades de padding/margin de Tailwind no aplican: el reset `*` de `globals.css` no está en una capa y las anula. Usar CSS propio para eso

## Deployment
- **GitHub Pages**: Deploy automatico a `https://jumanuu.github.io/Portafolio-Juan/`
- Base path en `vite.config.js`: `/Portafolio-Juan/`
- Variable `VITE_BASE_PATH` para overrides de entorno

## Reglas Importantes

1. **React 19** - usar features modernos de React
2. **Vite** - no usar Create React App
3. **JavaScript puro** - sin TypeScript
4. **Framer Motion** - animaciones de UI (motion.header, motion.div, etc.)
5. **Tailwind CSS** - para estilos utilitarios
6. **No hacer commit** de archivos en `/dist` o credenciales
