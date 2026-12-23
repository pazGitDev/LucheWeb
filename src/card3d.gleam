import gleam/string

const pi = 3.141592653589793

const secret = "250825"

const max_digits = 6

// ✏️ Textos del tutorial inicial (según dispositivo)
const pc_tutorial = "Mueve el mouse para ver a los lados y haz clic para interactuar"

const mobile_tutorial = "Mueve el teléfono para mirar a los lados y pulsa con el dedo para interactuar"

// ✏️ Imágenes PNG (fondo transparente) que se "graban" en las paredes laterales
// Guárdalas en la carpeta docs/img/
const left_art = "img/grabado-izq.png"

const right_art = "img/grabado-der.png"

// ✏️ Imagen de la cara delantera de la tarjeta (guárdala en docs/)
const card_image = "imagen.jpg"

// ✏️ Textos de la sala de la tarjeta
const gift_hint = "Pulsa para abrir tu regalo"

const flip_hint = "Pulsa para voltear"

// Texto pequeño en la parte inferior de la cara delantera
const front_caption = "Luche Chefcita"

// Mensaje de la cara trasera
const back_text = "Siempre haz buscado cuidarme, apreciarme y protegerme en todo aquello que no cualquiera podría, solamente tú. Me haz compartido tus costumbres, tus gustos y tambien tus platillos. Eres excelente cocinando, todo lo que haces alimenta mi corazón, por eso puedo decir que eres una gran artista. Te amo mi chefcita, gracias por servirme todo el amor del mundo en un platito tan bonito."

// Línea más pequeña debajo del mensaje
const back_subtext = "De pericotito para pericotita"

// Cada clic suma media vuelta (180°) al ángulo actual.
fn next_angle(current: Float) -> Float {
  current +. pi
}

fn add_digit(current: String, digit: String) -> String {
  case string.length(current) < max_digits {
    True -> current <> digit
    False -> current
  }
}

fn remove_digit(current: String) -> String {
  string.drop_end(current, 1)
}

fn is_correct(code: String) -> Bool {
  code == secret
}

@external(javascript, "./fx_ffi.mjs", "show_intro")
fn show_intro(
  pc_text: String,
  mobile_text: String,
  left_art: String,
  right_art: String,
  card_image: String,
  on_start: fn() -> Nil,
) -> Nil

@external(javascript, "./lock_ffi.mjs", "show_lock")
fn show_lock(
  left_art: String,
  right_art: String,
  add_digit: fn(String, String) -> String,
  remove_digit: fn(String) -> String,
  is_correct: fn(String) -> Bool,
  on_unlock: fn() -> Nil,
) -> Nil

@external(javascript, "./card_ffi.mjs", "start")
fn start(
  image_url: String,
  front_caption: String,
  back_text: String,
  back_subtext: String,
  gift_hint: String,
  flip_hint: String,
  next_angle: fn(Float) -> Float,
) -> Nil

pub fn main() -> Nil {
  show_intro(pc_tutorial, mobile_tutorial, left_art, right_art, card_image, fn() {
    show_lock(left_art, right_art, add_digit, remove_digit, is_correct, fn() {
      start(
        card_image,
        front_caption,
        back_text,
        back_subtext,
        gift_hint,
        flip_hint,
        next_angle,
      )
    })
  })
}
