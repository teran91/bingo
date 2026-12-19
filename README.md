# Bingo Live QR

Aplicación web de **Bingo interactivo multijugador en tiempo real** con:
- **Pantalla principal (`/screen`)**: tablero del 1 al 75, última balota y código QR dinámico.
- **Control del animador (`/host`)**: botón para sacar números, mostrar/ocultar QR y reiniciar partida.
- **Cartón digital (`/play`)**: ingreso sin registro, marcado automático o manual y validación de ¡Bingo! en el servidor.

## Requisitos
- [Node.js](https://nodejs.org/) v18 o superior.

## Instalación y ejecución local
```bash
npm install
npm start
```
Luego abre `http://localhost:3000` en tu navegador.

## Cómo subirlo a GitHub
```bash
git init
git add .
git commit -m "Initial commit: Bingo Live QR"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

## Despliegue recomendado
Funciona directamente en servicios que soporten WebSockets (Node.js) como **Render**, **Railway** o **Fly.io**.
- Build command: `npm install`
- Start command: `npm start`
