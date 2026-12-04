const main = document.querySelector('main');
const formato = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

function nodo(etiqueta, texto, clase) {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
}

function boton(texto, accion, clase) {
  const elemento = nodo('button', texto, clase);
  elemento.type = 'button';
  elemento.addEventListener('click', accion);
  return elemento;
}

function aviso(clase = 'feedback') {
  const elemento = nodo('p', '', clase);
  elemento.setAttribute('role', 'status');
  return elemento;
}

function panel(...contenido) {
  const elemento = nodo('section', undefined, 'panel');
  elemento.append(...contenido);
  return elemento;
}

function encabezado(vista, titulo, descripcion) {
  vista.append(nodo('h1', titulo), nodo('p', descripcion, 'intro'));
}

async function api(ruta, metodo = 'GET', datos) {
  const respuesta = await fetch('/api/' + ruta, {
    method: metodo,
    headers: datos ? { 'Content-Type': 'application/json' } : undefined,
    body: datos ? JSON.stringify(datos) : undefined
  });
  const cuerpo = await respuesta.json();
  if (!respuesta.ok) throw new Error(cuerpo.mensaje);
  return cuerpo;
}

function fecha(valor) {
  return valor.split('-').reverse().join('/');
}

function tabla(titulos) {
  const elemento = nodo('table');
  const encabezados = elemento.createTHead().insertRow();
  for (const titulo of titulos) {
    const celda = nodo('th', titulo);
    celda.scope = 'col';
    encabezados.append(celda);
  }
  const cuerpo = elemento.createTBody();
  const bloque = nodo('div', undefined, 'table-wrap');
  bloque.append(elemento);
  return { bloque, cuerpo };
}

function fila(cuerpo, valores) {
  const elemento = cuerpo.insertRow();
  for (const valor of valores) {
    const celda = elemento.insertCell();
    if (valor instanceof Node) celda.append(valor);
    else celda.textContent = valor;
  }
}

function selector(procesos, actual, etiqueta) {
  const campo = nodo('select');
  for (const proceso of procesos) {
    campo.add(new Option(proceso.nombre + ' · ' + proceso.periodo + ' · ' + proceso.estado, proceso.id));
  }
  campo.value = actual?.id ?? '';
  const label = nodo('label', etiqueta, 'select-label');
  label.append(campo);
  return { label, campo };
}

function datosProceso(proceso) {
  const bloque = nodo('div', undefined, 'section-title');
  const ficha = nodo('div');
  ficha.append(nodo('h2', proceso.nombre), nodo('p', proceso.periodo + ' · ' + fecha(proceso.fecha) + ' · ' + proceso.inicio.slice(0, 5) + ' a ' + proceso.fin.slice(0, 5) + ' (Lima)', 'muted'));
  bloque.append(ficha, nodo('span', proceso.estado, 'badge ' + proceso.estado.toLowerCase()));
  return bloque;
}

function mostrarAlElegir(campo, destino, cargar) {
  let consulta = 0;
  const actualizar = async () => {
    const ticket = ++consulta;
    const estado = aviso();
    estado.textContent = 'Cargando…';
    destino.replaceChildren(estado);
    try {
      const contenido = await cargar(campo.value);
      if (ticket === consulta) destino.replaceChildren(contenido);
    } catch (error) {
      estado.textContent = error.message;
    }
  };
  campo.addEventListener('change', actualizar);
  return actualizar();
}

async function home(vista) {
  encabezado(vista, 'Resultados electorales', 'Consulta el recuento de votos del proceso en curso y de las elecciones anteriores.');
  const procesos = await api('procesos');
  const actual = procesos.find(proceso => proceso.estado === 'Activo')
    ?? procesos.find(proceso => proceso.estado === 'Cerrado') ?? procesos[0];
  const { label, campo } = selector(procesos, actual, 'Proceso electoral');
  const resumen = nodo('div');
  vista.append(panel(label), resumen);
  await mostrarAlElegir(campo, resumen, async id => {
    const { proceso, total, candidatos } = await api('procesos/' + id + '/resultados');
    const { bloque, cuerpo } = tabla(['Candidato', 'Votos', 'Porcentaje']);
    for (const candidato of candidatos) {
      const nombre = nodo('div');
      nombre.append(nodo('strong', candidato.nombre), nodo('div', candidato.slogan, 'muted'));
      const proporcion = nodo('div', undefined, 'proportion');
      const barra = nodo('progress');
      barra.max = 100;
      barra.value = candidato.porcentaje;
      barra.setAttribute('aria-label', 'Porcentaje de votos de ' + candidato.nombre);
      proporcion.append(barra, nodo('span', formato.format(candidato.porcentaje) + ' %'));
      fila(cuerpo, [nombre, candidato.votos, proporcion]);
    }
    return panel(datosProceso(proceso), bloque, nodo('p', 'Total de votos emitidos: ' + total, 'total'));
  });
}

function abrirFormulario(plantilla, titulo, configurar) {
  const dialogo = nodo('dialog');
  const form = document.getElementById(plantilla).content.firstElementChild.cloneNode(true);
  dialogo.append(nodo('h2', titulo), form);
  dialogo.setAttribute('aria-label', titulo);
  dialogo.addEventListener('close', () => dialogo.remove());
  form.querySelector('[data-cancel]').addEventListener('click', () => dialogo.close());
  configurar(form, dialogo);
  document.body.append(dialogo);
  dialogo.showModal();
}

function enviarFormulario(form, operacion) {
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const estado = form.querySelector('.feedback');
    const enviar = form.querySelector('[type="submit"]');
    enviar.disabled = true;
    estado.textContent = '';
    try {
      await operacion();
    } catch (error) {
      estado.textContent = error.message;
    } finally {
      enviar.disabled = false;
    }
  });
}

function confirmar(titulo, mensaje, accion) {
  const dialogo = nodo('dialog');
  dialogo.setAttribute('aria-label', titulo);
  const cancelar = boton('Cancelar', () => dialogo.close(), 'secondary');
  const aceptar = boton('Confirmar', async () => {
    dialogo.close();
    await accion();
  });
  dialogo.append(nodo('h2', titulo), nodo('p', mensaje), cancelar, aceptar);
  dialogo.addEventListener('close', () => dialogo.remove());
  document.body.append(dialogo);
  dialogo.showModal();
}

async function trabajadores(vista) {
  encabezado(vista, 'Trabajadores', 'Administra el padrón habilitado para sufragar.');
  const resumen = nodo('h2', 'Padrón');
  const estado = aviso();
  const { bloque, cuerpo } = tabla(['ID', 'DNI', 'Apellidos', 'Nombres', 'Género', 'Nacimiento', 'Contrato', 'Acciones']);

  function editar(persona) {
    abrirFormulario('trabajador-form', persona ? 'Editar trabajador' : 'Nuevo trabajador', (form, dialogo) => {
      if (persona) {
        for (const campo of new FormData(form).keys()) form.elements.namedItem(campo).value = persona[campo];
      }
      enviarFormulario(form, async () => {
        await api(persona ? 'trabajadores/' + persona.id : 'trabajadores', persona ? 'PUT' : 'POST', Object.fromEntries(new FormData(form)));
        dialogo.close();
        await cargar(persona ? 'Trabajador actualizado.' : 'Trabajador registrado.');
      });
    });
  }

  async function cargar(mensaje = '') {
    try {
      const personas = await api('trabajadores');
      cuerpo.replaceChildren();
      resumen.textContent = 'Padrón · ' + personas.length + ' trabajadores';
      for (const persona of personas) {
        const acciones = nodo('div', undefined, 'actions');
        acciones.append(
          boton('Editar', () => editar(persona), 'secondary'),
          boton('Eliminar', () => confirmar('Eliminar trabajador', '¿Deseas eliminar a ' + persona.nombres + ' ' + persona.apellidos + ' del padrón?', async () => {
            try {
              const respuesta = await api('trabajadores/' + persona.id, 'DELETE');
              await cargar(respuesta.mensaje);
            } catch (error) {
              estado.textContent = error.message;
            }
          }), 'danger')
        );
        fila(cuerpo, [persona.id, persona.dni, persona.apellidos, persona.nombres, persona.genero,
          fecha(persona.fechanacimiento), persona.tipocontrato, acciones]);
      }
      estado.textContent = mensaje;
    } catch (error) {
      estado.textContent = error.message;
    }
  }

  const titulo = nodo('div', undefined, 'section-title');
  titulo.append(resumen, boton('Nuevo trabajador', () => editar()));
  vista.append(panel(titulo, estado, bloque));
  await cargar();
}

async function equipos(vista, seleccionado) {
  encabezado(vista, 'Equipos y procesos', 'Consulta las candidaturas y propuestas, o programa una elección.');
  const procesos = await api('procesos');
  const actual = procesos.find(proceso => proceso.id === seleccionado)
    ?? procesos.find(proceso => proceso.estado === 'Activo') ?? procesos[0];
  const { label, campo } = selector(procesos, actual, 'Proceso electoral');
  const controles = nodo('div', undefined, 'section-title controls');
  const detalle = nodo('div');

  function nuevo() {
    abrirFormulario('proceso-form', 'Nuevo proceso electoral', (form, dialogo) => {
      const lista = form.querySelector('[data-equipos]');
      const agregar = form.querySelector('[data-agregar]');
      function actualizar() {
        agregar.disabled = lista.childElementCount >= 5;
        for (const quitar of lista.querySelectorAll('[data-quitar]')) quitar.disabled = lista.childElementCount <= 1;
      }
      function candidato() {
        const campos = document.querySelector('#candidato-form').content.firstElementChild.cloneNode(true);
        campos.querySelector('[data-quitar]').addEventListener('click', () => {
          campos.remove();
          actualizar();
        });
        lista.append(campos);
        actualizar();
      }
      agregar.addEventListener('click', candidato);
      candidato();
      enviarFormulario(form, async () => {
        const datos = {};
        for (const nombre of ['nombre', 'objetivo', 'periodo', 'fecha', 'inicio', 'fin']) {
          datos[nombre] = form.elements.namedItem(nombre).value;
        }
        datos.candidatos = Array.from(lista.children, campos => ({
          nombre: campos.querySelector('[name="nombre"]').value,
          slogan: campos.querySelector('[name="slogan"]').value,
          propuestas: campos.querySelector('textarea').value.split('\n').map(texto => texto.trim()).filter(Boolean)
        }));
        const { id } = await api('procesos', 'POST', datos);
        dialogo.close();
        if (!vista.isConnected) return;
        vista.replaceChildren();
        await equipos(vista, id);
      });
    });
  }

  controles.append(label, boton('Nuevo proceso', nuevo));
  vista.append(panel(controles), detalle);
  await mostrarAlElegir(campo, detalle, async id => {
    const { proceso, candidatos } = await api('procesos/' + id + '/equipos');
    const tarjetas = nodo('div', undefined, 'cards');
    for (const candidato of candidatos) {
      const propuestas = nodo('ul');
      candidato.propuestas.forEach(propuesta => propuestas.append(nodo('li', propuesta)));
      const tarjeta = nodo('article', undefined, 'card');
      tarjeta.append(nodo('h3', candidato.nombre), nodo('p', candidato.slogan, 'slogan'), propuestas);
      tarjetas.append(tarjeta);
    }
    const creacion = new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima'
    }).format(new Date(proceso.creado_en.replace(' ', 'T') + 'Z'));
    return panel(datosProceso(proceso), nodo('p', proceso.objetivo), nodo('p', 'Creado el ' + creacion + ' (Lima)', 'muted'), tarjetas);
  });
}

function sufragio(vista) {
  encabezado(vista, 'Sufragio', 'Ingresa tu DNI para consultar los procesos en los que puedes votar.');
  const form = nodo('form', undefined, 'lookup');
  const label = nodo('label', 'Número de DNI');
  const dni = nodo('input');
  dni.required = true;
  dni.inputMode = 'numeric';
  dni.pattern = '[0-9]{8}';
  dni.maxLength = 8;
  dni.placeholder = '8 dígitos';
  const buscar = nodo('button', 'Buscar');
  label.append(dni);
  form.append(label, buscar);
  const estado = aviso();
  const detalle = nodo('div', undefined, 'stack');
  vista.append(panel(form, estado), detalle);

  dni.addEventListener('input', () => {
    if (!buscar.disabled) detalle.replaceChildren();
  });
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const numero = dni.value;
    buscar.disabled = true;
    dni.readOnly = true;
    estado.textContent = 'Consultando…';
    detalle.replaceChildren();
    try {
      const respuesta = await api('sufragio/consultar', 'POST', { dni: numero });
      estado.textContent = '';
      detalle.append(nodo('h2', respuesta.nombre));
      if (!respuesta.procesos.length) detalle.append(panel(nodo('p', 'No existen comicios activos en este momento.')));
      for (const proceso of respuesta.procesos) {
        const tarjetas = nodo('div', undefined, 'cards');
        if (proceso.sufrago) tarjetas.append(nodo('p', 'Ya sufragaste en este proceso.'));
        for (const candidato of proceso.candidatos) {
          const elegir = boton('', () => confirmar('Confirmar voto', '¿Estás seguro de votar por ' + candidato.nombre + ' en ' + proceso.nombre + '?', async () => {
            for (const opcion of detalle.querySelectorAll('button')) opcion.disabled = true;
            buscar.disabled = true;
            dni.readOnly = true;
            try {
              const resultado = await api('sufragio/votar', 'POST', { dni: numero, procesoId: proceso.id, candidatoId: candidato.id });
              detalle.replaceChildren();
              form.reset();
              estado.textContent = resultado.mensaje;
              dni.focus();
            } catch (error) {
              detalle.replaceChildren();
              estado.textContent = error.message;
            } finally {
              buscar.disabled = false;
              dni.readOnly = false;
            }
          }), 'card option');
          elegir.append(nodo('strong', candidato.nombre), nodo('span', candidato.slogan));
          tarjetas.append(elegir);
        }
        detalle.append(panel(datosProceso(proceso), tarjetas));
      }
    } catch (error) {
      estado.textContent = error.message;
    } finally {
      buscar.disabled = false;
      dni.readOnly = false;
    }
  });
}

const paginas = { home, trabajadores, equipos, sufragio };
async function navegar() {
  const destino = location.hash.slice(1);
  const pagina = Object.hasOwn(paginas, destino) ? destino : 'home';
  for (const enlace of document.querySelectorAll('nav a')) {
    if (enlace.hash === '#' + pagina) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
  const vista = nodo('div', undefined, 'stack');
  main.replaceChildren(vista);
  try {
    await paginas[pagina](vista);
  } catch (error) {
    const estado = aviso();
    estado.textContent = error.message;
    vista.append(estado);
  }
}
window.addEventListener('hashchange', navegar);
navegar();
