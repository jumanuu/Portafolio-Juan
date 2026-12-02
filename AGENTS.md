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
│   ├── config/      # islandShape.js (contorno, foso, carreteras), zones.js (7 secciones), cityLayout.js (contenido con semilla), collisionGroups.js
│   ├── store/       # useGameStore (zustand, estado de UI) + gameRefs (estado mutable por frame)
│   ├── buildings/   # Edificios con formas (archetypes.js) y sus rupturas (breaks/)
│   ├── showroom/    # Sala de muestras de edificios (?showroom)
│   ├── car/ camera/ world/ effects/   # Escena 3D
│   └── ui/          # HUD, panel de zona, minimapa, joystick, intro
├── App.jsx          # Elige modo clásico (por defecto) o juego (#game en la URL; sin WebGL → clásico)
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
- El mapa es una isla con 7 secciones unidas por una carretera curva (Inicio, MegaGuay, Skills, Freelance, Educación, Contacto, Feedback; el formulario de opiniones está en Feedback, no en Contacto). Se diseña en coordenadas de pantalla (u derecha, v abajo) que `toWorld` pasa al mundo, para que la vista isométrica coincida con el diseño
- Para mover una sección: `SECTION_SCREEN` en `game/config/islandShape.js` (debe quedar a ~12 de la carretera; los puntos de control de la carretera están en `ROAD_DEFS`). Para cambiar su panel o icono: `game/config/zones.js`
- `islandShape.js` también da `groundHeight`, `isDryLand`, `isWater`, `nearestOnRoads`: úsalos para colocar cosas en tierra firme
- El coche flota: no tiene gravedad ni choca con el suelo; `car/Car.jsx` fija su altura con `floorHeight` (`islandShape.js`) y su collider va separado del suelo. Así no se engancha en las aristas del trimesh
- Choques fuertes: `crashAt(x, z, other)` (árboles y palmeras; un objeto de `propModels.js` con `crash: true` también) en `store/useGameStore.js` mira la velocidad del coche hacia el obstáculo; desde `CRASH_SPEED` (14) llenan `gameRefs.crash` y `car/Car.jsx` lanza el coche hacia atrás en un vuelo sin control con voltereta. Más lento: el árbol frena. Las farolas nunca lanzan el coche: solo se tumban. Los edificios no lanzan el coche: se rompen y el coche los atraviesa. Para lanzar el coche desde otro sitio: `throwCar(nx, nz, power)`; para un trompo sin control: `spinCar(nx, nz, speed)` (`gameRefs.spin`, lo maneja `Car.jsx`). Con turbo y rápido, los árboles y palmeras de ambas islas se tumban en vez de lanzar el coche (`world/props/useTreeFall.js`: apaga el collider del árbol, lo hace caer y lo levanta a los 9 s)
- Misión del portal (`config/quest.js`, `quest/`, `ui/QuestHud.jsx`): 5 piezas (`PIECES`, con haz de luz y sensor) repartidas por el mapa; `cityLayout.js` quita lo que caiga encima. La micro isla (`MICRO_*`, ancho del muelle `PIER_WIDTH`, meseta y escalera `PLATEAU_*` en `islandShape.js`) está al final del muelle y tiene el arco (`quest/Portal.jsx`). Estados de `portal` en el store: `off` → `installed` (piezas puestas) → `charging` (5 anillos bajo el agua, `TIDE_RINGS`, en `CHARGE_TIME` s) → `on` (se abre al cruzar el último anillo, sin turbo; luego basta con cruzar el arco). La lógica está en `quest/questLogic.js`. El progreso no se guarda
- Isla de los dinosaurios (al otro lado del portal): forma, sendero, lugares y contenido con semilla en `config/dinoIsland.js` (lejos del mapa, en `DINO_CENTER`; `DINO_SCALE` agranda el diseño; `dinoGround`/`dinoFloor` dan la altura, con la fosa del kraken en el mar). Escena en `dino/DinoIsland.jsx` (terreno con trimesh, mar, volcán, plantas con `crashAt`, nido, portal de vuelta). `area` del store ("island" | "dino") oculta la otra isla, cambia el color de las 3 luces (`AreaLights` en `world/City.jsx`, sin añadir luces), el cielo y niebla (`DINO_SKY`) y el minimapa. El portal de vuelta deja el coche en `ISLAND_RETURN`
- Dinosaurios (`dino/`, lógica común en `dinoLogic.js`, modelos en `dinoModels.jsx` con props `*Ref` para las articulaciones; solo actúan con `area === "dino"`; cantidades en `TREXES`, `TRIKES`, `RAPTORS`, `ANKY_SCREENS` y `PTEROS` de `config/dinoIsland.js`; deambulan por zonas amplias `TRIKE_RANGE`, `RAPTOR_RANGE` y `ANKY_HOMES` (más grandes que el prado y el nido dibujados, para que se crucen); en calidad baja se dibujan solo `LOW_QUALITY_DINOS`): 2 T-Rex (recorren el sendero en sentidos opuestos, con patas de tres tramos; en el minimapa `gameRefs.dino.trexes`; persigue a 23 u/s sin límite de tiempo, solo se rinde si el coche pasa `SEA_GIVE_UP` s en el agua, y si muerde `biteCar()` suelta chispas, `car/Sparks.jsx` con `gameRefs.sparks`, y lanza el coche con `throwCar`), triceratops (golpe tipo alien con `knock`; al levantarse carga y lanza el coche con `throwCar`), velociraptores (esquivan el coche sin turbo, golpe tipo alien, y con `gameRefs.boost` corren en formación junto al coche), anquilosaurio (collider sólido; un choque rápido da `spinCar` y él da un saltito con una vuelta completa barriendo con la maza) pteranodones (ambientales, a veces bajan en picada sobre el coche) y kraken (`dino/Kraken.jsx`, en la fosa `KRAKEN`: si el coche nada a su alcance un tentáculo lo persigue a 15 u/s; si lo atrapa, `gameRefs.kraken` y `Car.jsx` lo hunden a la fosa y reaparece en la playa)
- Peleas entre dinosaurios (`dino/dinoFights.js`): cada T-Rex, cada 15–30 s mientras patrulla (`HUNT_EVERY`, alcance `HUNT_RANGE`), caza al dino tranquilo más cercano (`findPrey`, estados en `gameRefs.dino.all` con `kind`, `fight`, `flee`, `huntedBy`). Pelean `FIGHT_TIME` (5 s) y luego cada uno huye `FLEE_TIME` (3 s). Triceratops: el resto de la manada embiste (`rally`) y lo manda a volar (`throwRex`, modos `thrown`/`down`/`getUp` del T-Rex). Raptores: el resto huye (`scatter`). Anquilosaurio: coletazos (`tailHitRex`). Si el coche tumba a la víctima, la pelea termina. Avisos `trexVs*` y `trikesThrowRex` solo con el coche cerca
- Mar de la isla de los dinosaurios: `dinoSea` en `config/dinoIsland.js` (con semilla) y `dino/DinoSea.jsx` (rocas, esponjas, abanicos, algas gigantes, matas de algas, peces, amonites, plesiosaurios y luces de la fosa). Sin física
- Profundidades de la isla de los dinosaurios (`config/dinoIsland.js`): barrancos secos en tierra (`RAVINES`, cauce y lomas en `dinoGround`) que siguen en el mar como cañones (`CANYONS`), y un talud más allá de la plataforma (`DROP_OFF`). El fondo del mar se oscurece con la profundidad (`getSeaFloorMaterial`)
- Pendientes y saltos (`car/Car.jsx`): en tierra el coche sigue la pendiente (`hoverVy`: velocidad que pide el suelo más el muelle; en el agua solo el muelle, suave); cuesta arriba frena y cuesta abajo acelera (`SLOPE_DRAG`). Si el suelo cae más rápido de lo que `CAR_GRAVITY` puede seguir (una cresta), despega (`gameRefs.air`, impulso hasta `JUMP_MAX_VY`) y vuela hasta tocar el suelo. El modelo se inclina con el terreno (cabeceo y alabeo midiendo `rideHeight` alrededor) y en el aire el morro sigue la trayectoria
- Altura del coche: `car/rideHeight.js` (isla de los dinosaurios, muelle, suelo de ambas islas y `SUB_DEPTH` bajo el agua; en aguas hondas de los dinosaurios baja hasta `DINO_DIVE_DEPTH` con `dinoDiveLimit`)
- Agua alrededor (y en el foso de Skills): el coche pasa a modo submarino (sigue el fondo hasta y = -1.9, más lento) y deja burbujas o espuma (`car/Bubbles.jsx`); salpica al entrar y salir (`car/Splash.jsx`). `gameRefs.water` indica si está en el agua o sumergido
- Límite del mar (`car/Car.jsx`, `seaLimits`): al pasar `SEA_LIMIT` / `MICRO_SEA_LIMIT` / `DINO_SEA_LIMIT` desde la orilla el motor se apaga (`gameRefs.drown`, aviso `engineOff`): el coche sigue con su inercia frenada por el agua, se hunde y a los `DROWN_TIME` s vuelve al inicio (`CAR_SPAWN`, o `DINO_SPAWN` en la isla de los dinosaurios). `SEA_MARGIN` más allá hay una pared (`stopLeaving`) de seguridad
- Cruces de carreteras: extremos de carreteras abiertas sobre otra (`JUNCTIONS` en `world/Ground.jsx`); ahí se cortan las marcas y se ponen pasos de cebra en cada brazo
- Mar: `config/seaLayout.js` (contenido con semilla), `world/SeaFloor.jsx` (arena del fondo, rocas, corales neón, kelp y matas de algas cerca de la orilla) y `world/SeaLife.jsx` (bancos de peces, medusas, mantas y delfines que saltan). Sin física: el submarino pasa entre ellos
- Texturas de suelo y árboles dibujadas en canvas: `world/groundTextures.js` (UV en coordenadas de mundo con `setWorldUV`). Estilo maqueta: manchas grandes de 2-3 tonos suaves, poco ruido fino. La hierba de los dinosaurios usa `meadow` (verdes pastel) y color por vértice (`paintMeadow` en `DinoIsland.jsx`)
- Algas (`world/seaweed.js`): matas low-poly y `withSideSway`, que las mece de lado a lado en el eje horizontal de la pantalla (instancias giradas solo 0 o π). Lo usan las matas y el kelp de ambos mares; posiciones en `sea.seaweed` y `dinoSea.seaweed` (semilla aparte). No hay línea de espuma en la orilla
- Edificios: pared lavanda como el suelo (`WALL` en `world/materials.js`, mezclada con el tinte) y textura de fachada (`map` con marcos, cristal y alféizar; `emissiveMap` con las ventanas encendidas). Los bordes de cada celda deben quedar como pared: techos e interiores usan `DARK_UV`
- Líneas y anillos del suelo (bordes de plazas, foso, anillos de zona, espuma del foso): se cortan donde pasa una carretera con `offRoad` (`config/islandShape.js`)
- Sombras horneadas (`world/bakedShade.js`): `createShadeTexture` dibuja una vez al cargar la oclusión y la sombra proyectada (dirección `SUN_POSITION`) de cada objeto en una textura de mundo; `withBakedShade` la aplica al suelo (`Ground.jsx`, terreno de `DinoIsland.jsx`). Los objetos de cada isla salen de `world/islandShade.js` y `dino/dinoShade.js`: si añades edificios, árboles o rocas grandes, añádelos ahí. `withGroundAO` / `groundAOVariant` oscurecen la base de los objetos según su y local (la base debe estar en y = 0 o usar `base`)
- Sombra dinámica: solo el sol de `AreaLights` (mapa 1024, ±20, sigue al coche). Proyectan sombra solo el coche, los dinosaurios (`Part`) y los aliens (envolver en `world/ShadowCaster.jsx`); reciben solo las mallas de suelo. Nunca en InstancedMesh. Sin sombras en calidad baja; si cae el FPS, `dynamicShadows` (store) la congela sin recompilar shaders
- Copas de los árboles de `Props.jsx`: icosaedro facetado con colores por vértice horneados según el sol (material sin luces)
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
- Modo clásico por defecto; el juego se abre con `#game` en la URL (el botón alto de la derecha, `modeSwitch.css`, lo pone). Sin WebGL se usa siempre el clásico
- Arranque del juego: `App.jsx` precarga el chunk (`loadGame`) desde el clásico (a los 2,5 s en reposo, salvo ahorro de datos o 2g, y al acercarse al botón). La pantalla «Isla Xenópolis» (`game/ui/LoadingScreen.jsx`, `styles/loadingScreen.css`, en el bundle principal) sale durante la descarga y sigue encima del juego hasta que `game/SceneReady.jsx` avisa (shaders compilados con `compileAsync` y 20 frames seguidos sin tirones, tope 25 s); la tarjeta de bienvenida se monta después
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
