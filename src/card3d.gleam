import gleam/string

const pi = 3.141592653589793

const secret = "250825"

const max_digits = 6

// Textos del tutorial inicial (según dispositivo)
const pc_tutorial = "Mueve el mouse para ver a los lados y haz clic para interactuar"

const mobile_tutorial = "Mueve el teléfono para mirar a los lados y pulsa con el dedo para interactuar"

// ✏️ Textos de los papeles (usa \n para saltos de línea)
const left_note = "Es una fecha. \n\n ¡Una fecha que te encanta!"

const right_note = "Ocurrió después\n de un beso."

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
  on_start: fn() -> Nil,
) -> Nil

@external(javascript, "./lock_ffi.mjs", "show_lock")
fn show_lock(
  left_note: String,
  right_note: String,
  add_digit: fn(String, String) -> String,
  remove_digit: fn(String) -> String,
  is_correct: fn(String) -> Bool,
  on_unlock: fn() -> Nil,
) -> Nil

@external(javascript, "./card_ffi.mjs", "start")
fn start(
  image_url: String,
  back_text: String,
  next_angle: fn(Float) -> Float,
) -> Nil

pub fn main() -> Nil {
  show_intro(pc_tutorial, mobile_tutorial, fn() {
    show_lock(left_note, right_note, add_digit, remove_digit, is_correct, fn() {
      start(
        "imagen.jpg",
        "Siempre haz buscado cuidarme, consentirme, y hacerme sentir lo más valioso y apreciado posible. No voy a olvidar todas las veces que haz preparado algo para que comamos, realmente se nota que todo lo haces con cariño y por ello siempre apreciare toda obra tuya, pues se que proviene de una gran chef.",
        next_angle,
      )
    })
  })
}
