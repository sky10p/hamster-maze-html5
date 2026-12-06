import type {CSSProperties, ReactNode} from "react";
import {
  AbsoluteFill, CanvasImage, Easing, Interactive, Sequence, staticFile,
  Track, interpolate, useCurrentFrame, useVideoConfig,
} from "remotion";
import {Video} from "@remotion/media";

const cream = "#f8eedb";
const dark = "#35271e";
const subdued = "#605146";
const rust = "#a3422e";
const moss = "#5c6940";
const border = "#ded0b5";
const serif = "Georgia, 'Times New Roman', serif";
const sans = "'Segoe UI', Arial, sans-serif";
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;
const paper: CSSProperties = {
  color: dark,
  backgroundColor: cream,
  backgroundImage: "radial-gradient(ellipse at 87% 2%, #f6dfb4 0%, transparent 57%),radial-gradient(#92583222 0.8px, transparent 1.2px)",
  backgroundSize: "auto, 13px 13px",
  fontFamily: sans,
};

const upper: CSSProperties = {
  textTransform: "uppercase", letterSpacing: ".15em", fontSize: 24,
  fontWeight: 750, color: moss,
};

function Heading({overline, title, lead}: {overline: string; title: string; lead: string}) {
  const frame = useCurrentFrame();
  return (
    <Interactive.Div
      name="Título y descripción"
      style={{
        position: "absolute", left: 100, top: 82,
        translate: interpolate(frame, [0, 16], ["0px 12px", "0px 0px"], {...clamp, easing: easeOut}),
      }}
    >
      <div style={upper}>{overline}</div>
      <h2 style={{font: "bold 84px/.98 " + serif, letterSpacing: "-.058em", margin: "15px 0 15px"}}>{title}</h2>
      <p style={{fontSize: 32, color: subdued, margin: 0}}>{lead}</p>
    </Interactive.Div>
  );
}

function Opening() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={paper}>
      <Interactive.Div
        name="Ilustración SVG"
        style={{
          position: "absolute", left: 927, top: 210, width: 895, height: 605,
          borderRadius: 42, overflow: "hidden", boxShadow: "0 30px 56px #70462d29",
          translate: interpolate(frame, [0, 26], ["0px 26px", "0px 0px"], {...clamp, easing: easeOut}),
        }}
      >
        <CanvasImage src={staticFile("habitat.svg")} style={{width: 895, height: 605}} />
      </Interactive.Div>
      <Interactive.Div name="Título principal" style={{position: "absolute", left: 112, top: 218, width: 795}}>
        <div style={{...upper, marginBottom: 33}}>Antes y después</div>
        <h1 style={{font: "bold 176px/.81 " + serif, letterSpacing: "-.082em", margin: 0}}>
          Hamster<br/><em style={{color: rust}}>Maze.</em>
        </h1>
        <p style={{fontSize: 37, color: subdued, margin: "49px 0 0", maxWidth: 650, lineHeight: 1.25}}>
          Del proyecto universitario a una nueva versión.
        </p>
      </Interactive.Div>
      <div style={{position: "absolute", left: 112, right: 100, bottom: 106, height: 3, backgroundColor: border}}>
        <Interactive.Div
          name="Línea de entrada"
          style={{
            height: 3, backgroundColor: rust,
            width: interpolate(frame, [0, 135], ["6%", "100%"], {...clamp, easing: easeOut}),
          }}
        />
      </div>
    </AbsoluteFill>
  );
}

function ComparePanel({name, source, after, description}: {
  name: string; source: string; after?: boolean; description: string;
}) {
  return (
    <div style={{minWidth: 0}}>
      <div style={{...upper, fontSize: 22, color: after ? rust : subdued, marginBottom: 12}}>{name}</div>
      <div style={{borderRadius: 22, background: "#fffaf2", border: "2px solid " + border, overflow: "hidden", boxShadow: "0 14px 28px #5f472016"}}>
        <CanvasImage src={staticFile(source)} style={{display: "block", width: "100%", aspectRatio: "8/5"}}/>
      </div>
      <div style={{fontSize: 29, color: dark, marginTop: 16, fontWeight: 650}}>{description}</div>
    </div>
  );
}

function Comparison({arena = false}: {arena?: boolean}) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={paper}>
      {arena ? (
        <Heading overline="En partida" title="El laberinto gana espacio" lead="Los dos jugadores conservan las flechas y WASD."/>
      ) : (
        <Heading overline="Pantalla de inicio" title="Una bienvenida ilustrada" lead="El objetivo y los controles se leen antes de empezar."/>
      )}
      <Interactive.Div
        name="Capturas antes y ahora"
        style={{
          position: "absolute", left: 100, right: 100, top: 335,
          display: "grid", gridTemplateColumns: "1fr 1fr", gap: 34,
          translate: interpolate(frame, [0, 18], ["0px 12px", "0px 0px"], {...clamp, easing: easeOut}),
        }}
      >
        <ComparePanel
          name="Antes"
          source={arena ? "before-maze.png" : "before-intro.png"}
          description={arena ? "Foto bajo el tablero y reinicio aislado" : "Foto de la jaula y texto sobre el lienzo"}
        />
        <ComparePanel
          name="Ahora"
          source={arena ? "after-maze.png" : "after-intro.png"}
          description={arena ? "Tablero claro, marcadores y botón de reinicio" : "Ilustración SVG, teclas y botón Jugar"}
          after
        />
      </Interactive.Div>
    </AbsoluteFill>
  );
}

function DemoNotes({kind}: {kind: "fruit" | "restart"}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fruit = kind === "fruit";
  const active = frame >= (fruit ? 3.68 : 4.75) * fps ? 2 : frame >= (fruit ? 1 : 2.6) * fps ? 1 : 0;

  const note = (number: number, title: string, text: string) => (
    <div style={{
      borderLeft: "6px solid " + (active === number ? rust : border),
      background: active === number ? "#f5dec2" : "#fcf4e7",
      borderRadius: "0 13px 13px 0", padding: "17px 19px", minHeight: 124,
    }}>
      <strong style={{fontSize: 27, display: "block", marginBottom: 7}}>{title}</strong>
      <span style={{color: subdued, fontSize: 23, lineHeight: 1.23, display: "block"}}>{text}</span>
    </div>
  );

  return (
    <Interactive.Div name="Pasos de la demostración" style={{position: "absolute", left: 1264, right: 100, top: 389, display: "grid", gap: 16}}>
      {fruit ? (
        <>
          {note(0, "Antes", "El temporizador no llegaba a generar fruta.")}
          {note(1, "Al cabo de 1 segundo", "Aparece la primera fruta.")}
          {note(2, "+1 punto", "Las ruedas especiales también dan pases para paredes interiores.")}
        </>
      ) : (
        <>
          {note(0, "Volver a empezar", "El botón abre una confirmación.")}
          {note(1, "Cancelar o Escape", "La partida sigue con los mismos puntos.")}
          {note(2, "Reiniciar partida", "Laberinto nuevo, puntos y pases a cero.")}
        </>
      )}
    </Interactive.Div>
  );
}

function FruitFocus() {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const fruitOpacity = interpolate(frame, [fps, 1.2 * fps, 1.9 * fps, 2.15 * fps], [0, 1, 1, 0], clamp);
  const scoreOpacity = interpolate(frame, [3.65 * fps, 3.85 * fps, 7.7 * fps, 8 * fps], [0, 1, 1, 0], clamp);
  return (
    <>
      <Interactive.Div name="Destacar la primera fruta" style={{
        position: "absolute", left: 603, top: 659, width: 43, height: 43,
        borderRadius: "50%", border: "3px solid " + rust, opacity: fruitOpacity,
        boxShadow: "0 0 0 3px #fff9e8d4", pointerEvents: "none",
      }}/>
      <Interactive.Div name="Destacar el punto ganado" style={{
        position: "absolute", left: 543, top: 452, width: 51, height: 49,
        borderRadius: 9, border: "3px solid " + rust, opacity: scoreOpacity,
        boxShadow: "0 0 0 3px #fff9e8d4", pointerEvents: "none",
      }}/>
    </>
  );
}

function Demonstration({kind}: {kind: "fruit" | "restart"}) {
  const {fps} = useVideoConfig();
  const fruit = kind === "fruit";
  return (
    <AbsoluteFill style={paper}>
      <Heading
        overline={fruit ? "Demostración · Recoger fruta" : "Demostración · Reinicio"}
        title={fruit ? "Vuelve la fruta" : "Reiniciar pide confirmación"}
        lead={fruit ? "Una partida real, desde el primer fruto hasta el primer punto." : "Elige si quieres seguir jugando o empezar de cero."}
      />
      <Video
        name={fruit ? "Partida: aparece y se recoge una fruta" : "Partida: cancelar o confirmar el reinicio"}
        src={staticFile(fruit ? "fruit-gameplay.mp4" : "restart-gameplay.mp4")}
        durationInFrames={8 * fps}
        muted
        style={{
          position: "absolute", left: 100, top: 303, width: 1130, height: 706.25,
          borderRadius: 24, border: "2px solid " + border, boxShadow: "0 18px 34px #5f47201d",
        }}
      />
      {fruit && <FruitFocus/>}
      <DemoNotes kind={kind}/>
    </AbsoluteFill>
  );
}

function Narrow() {
  return (
    <AbsoluteFill style={paper}>
      <Interactive.Div name="Texto: pantallas estrechas" style={{position: "absolute", left: 108, top: 260, width: 760}}>
        <div style={upper}>Diseño adaptable</div>
        <h2 style={{font: "bold 92px/.99 " + serif, letterSpacing: "-.055em", margin: "20px 0 29px"}}>
          También en<br/>pantallas<br/><em style={{color: rust}}>estrechas.</em>
        </h2>
        <p style={{fontSize: 33, color: subdued, maxWidth: 690, lineHeight: 1.34}}>
          La intro, los marcadores y el tablero se ajustan al ancho. La partida sigue usando un teclado compartido.
        </p>
      </Interactive.Div>
      <Interactive.Div name="Intro a 390 px" style={{position: "absolute", left: 973, top: 111, background: dark, padding: 8, borderRadius: 26, boxShadow: "0 18px 30px #5f47202b"}}>
        <CanvasImage src={staticFile("mobile-intro.png")} style={{display: "block", width: 359, height: 777, borderRadius: 19}}/>
      </Interactive.Div>
      <Interactive.Div name="Partida a 390 px" style={{position: "absolute", left: 1406, top: 170, background: dark, padding: 8, borderRadius: 26, boxShadow: "0 18px 30px #5f47202b"}}>
        <CanvasImage src={staticFile("mobile-maze.png")} style={{display: "block", width: 359, height: 777, borderRadius: 19}}/>
      </Interactive.Div>
    </AbsoluteFill>
  );
}

function ToolRow({title, old, updated, delay}: {title: string; old: string; updated: string; delay: number}) {
  const frame = useCurrentFrame();
  return (
    <Interactive.Div name={title} style={{
      borderTop: "1px solid #816959", minHeight: 107, display: "grid",
      gridTemplateColumns: "235px 190px 60px 1fr", gap: 14, alignItems: "center",
      opacity: interpolate(frame, [delay - 8, delay + 8], [.45, 1], clamp),
    }}>
      <div style={{fontSize: 24, textTransform: "uppercase", letterSpacing: ".09em", fontWeight: 700, color: "#eac99e"}}>{title}</div>
      <div style={{fontSize: 35, color: "#e2d4c6"}}>{old}</div>
      <div style={{fontSize: 35, color: "#e19a6f"}}>→</div>
      <div style={{fontSize: 38, fontWeight: 750, color: "#fff2db"}}>{updated}</div>
    </Interactive.Div>
  );
}

function Tooling() {
  return (
    <AbsoluteFill style={{background: "#3d2c24", color: "#fff3de", fontFamily: sans}}>
      <Interactive.Div name="Título técnico" style={{position: "absolute", left: 100, top: 101}}>
        <div style={{...upper, color: "#edbb92"}}>Bajo el capó</div>
        <h2 style={{font: "bold 93px/.96 " + serif, letterSpacing: "-.06em", margin: "14px 0 0"}}>
          Herramientas renovadas
        </h2>
      </Interactive.Div>
      <div style={{position: "absolute", left: 100, top: 318, width: 950, borderBottom: "1px solid #816959"}}>
        <ToolRow title="Paquetes" old="Yarn 3" updated="pnpm 12" delay={8}/>
        <ToolRow title="Entorno" old="Node 18" updated="Node 24 LTS" delay={14}/>
        <ToolRow title="Compilación" old="Webpack 5" updated="Vite 8" delay={20}/>
        <ToolRow title="Pruebas" old="Jest 29" updated="Vitest 5" delay={26}/>
        <ToolRow title="Lenguaje" old="TypeScript 5" updated="TypeScript 7" delay={32}/>
      </div>
      <Interactive.Div name="Verificación de la migración" style={{
        position: "absolute", left: 1130, right: 100, top: 318, borderRadius: 26,
        color: dark, background: cream, padding: "41px 39px",
      }}>
        <div style={{...upper, fontSize: 23}}>GitHub Actions</div>
        <p style={{fontSize: 32, lineHeight: 1.24, margin: "15px 0 19px"}}>
          Instala con el lockfile de pnpm y comprueba tipos, pruebas y compilación.
        </p>
        <div style={{borderTop: "1px solid " + border, marginTop: 28, paddingTop: 20}}>
          <strong style={{fontSize: 80, fontFamily: serif, letterSpacing: "-.07em", color: rust}}>18</strong>
          <span style={{marginLeft: 17, fontSize: 29, fontWeight: 700}}>pruebas locales aprobadas</span>
        </div>
        <div style={{fontSize: 26, marginTop: 12, color: subdued}}>El juego sigue en el puerto <strong>8080</strong>.</div>
      </Interactive.Div>
    </AbsoluteFill>
  );
}

export function HamsterMazeFilm() {
  const {fps} = useVideoConfig();
  const backdrop: ReactNode = (
    <div style={{position: "absolute", inset: 0, background: cream}}/>
  );
  return (
    <AbsoluteFill>
      {backdrop}
      <Track name="Capítulos">
        <Sequence name="Presentación" durationInFrames={5 * fps}>
          <Opening/>
        </Sequence>
        <Sequence name="Inicio: antes y ahora" from={5 * fps} durationInFrames={8 * fps}>
          <Comparison/>
        </Sequence>
        <Sequence name="Tablero: antes y ahora" from={13 * fps} durationInFrames={7 * fps}>
          <Comparison arena/>
        </Sequence>
        <Sequence name="Fruta y puntuación" from={20 * fps} durationInFrames={8 * fps}>
          <Demonstration kind="fruit"/>
        </Sequence>
        <Sequence name="Reinicio con confirmación" from={28 * fps} durationInFrames={8 * fps}>
          <Demonstration kind="restart"/>
        </Sequence>
        <Sequence name="Vista estrecha" from={36 * fps} durationInFrames={5 * fps}>
          <Narrow/>
        </Sequence>
        <Sequence name="Migración técnica" from={41 * fps} durationInFrames={9 * fps}>
          <Tooling/>
        </Sequence>
      </Track>
    </AbsoluteFill>
  );
}
