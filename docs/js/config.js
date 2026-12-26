// Ajustes de la web. La apiKey y la dirección de la base de datos son las mismas del juego
// (son públicas por diseño: lo que protege los datos son las reglas de Firebase).
window.ANIMA_CONFIG = {
    apiKey: "AIzaSyC0GOKnMeJrISHA-GXyTwvoZE9UEbrKcBQ",
    databaseUrl: "https://animaonline-2c69c-default-rtdb.europe-west1.firebasedatabase.app/",
    paypalme: "VermilionGames",          // cobro manual; déjalo vacío para usar el servidor de la tienda
    servidorTienda: "https://anima-tienda.thefer4death.workers.dev",
    descarga: "",          // enlace al .zip o a itch.io; vacío = «muy pronto»
    contacto: ""           // correo o Discord para dudas y devoluciones
};
