
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

function prepararPanel() {
    const elementos = new Map<string, any>()

    function obtenerElemento(selector: string) {
        if (!elementos.has(selector)) {
            elementos.set(selector, {
                value: '',
                hidden: false,
                textContent: '',
                className: '',
                listeners: {} as Record<string, Function>,
                addEventListener(evento: string, callback: Function) {
                    this.listeners[evento] = callback
                },
                replaceChildren: vi.fn(),
                appendChild: vi.fn(),
                setAttribute: vi.fn(),
            })
        }

        return elementos.get(selector)
    }

    const document = {
        readyState: 'loading',
        querySelector: obtenerElemento,
        querySelectorAll: () => [],
        addEventListener: (evento: string, callback: Function) => {
            if (evento === 'DOMContentLoaded') callback()
        },
        createElement: (etiqueta: string) => ({
            tagName: etiqueta,
            textContent: '',
            className: '',
            value: '',
            selected: false,
            appendChild: vi.fn(),
            setAttribute: vi.fn(),
        }),
        createTextNode: (texto: string) => ({ textContent: texto }),
    }

    const consultar = vi.fn().mockImplementation((operacion: string) => {
        if (operacion.includes('query Yo')) {
            return Promise.resolve({
                yo: { id: '1', usuario: 'admin', rol: 'ADMIN' },
            })
        }

        if (operacion.includes('query Usuarios')) {
            return Promise.resolve({ usuarios: [] })
        }
        if (operacion.includes('ColaBarra')) {
            return Promise.resolve({ colaBarra: [] })
        }

        return Promise.reject(new Error('Credenciales inválidas'))
    })

    const fetch = vi.fn().mockImplementation(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
            pedidos: [],
            productos: [],
            facturado: 0,
            producto: null,
            promedio: 0,
            cantidadVendida: {},
        }),
    }))

    const codigo = readFileSync(
        resolve(process.cwd(), 'src/public/js/admin.js'),
        'utf8',
    )

    vm.runInNewContext(codigo, {
        document,
        window: { location: { search: '' }, consultar },
        fetch,
        Headers,
        URLSearchParams,
        console,
        setTimeout,
        clearTimeout,
        setInterval: vi.fn(() => 1),
        clearInterval: vi.fn(),
        alert: vi.fn(),
        confirm: vi.fn(() => false),
        FileReader: class { },
    })

    return { obtenerElemento, consultar, fetch }
}

describe('Panel de administración con GraphQL', () => {
    it('inicia sesión mediante consultar() con las variables de la spec 08', async () => {
        const { obtenerElemento, consultar } = prepararPanel()

        obtenerElemento('#login-usuario').value = 'admin'
        obtenerElemento('#login-password').value = 'secret'

        obtenerElemento('#form-login').listeners.submit({
            preventDefault: vi.fn(),
        })

        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('login('),
            {
                usuario: 'admin',
                contrasena: 'secret',
            },
        )
    })

    it('recupera la sesión mediante la consulta yo de la spec 08', () => {
        const { consultar } = prepararPanel()

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('yo'),
            {},
        )
    })

    it('cierra la sesión mediante la mutación logout de la spec 08', async () => {
        const { obtenerElemento, consultar } = prepararPanel()

        obtenerElemento('#btn-logout').listeners.click()

        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('logout'),
            {},
        )
    })

    it('carga los usuarios mediante la consulta GraphQL de la spec 09', async () => {
        const { consultar } = prepararPanel()

        consultar.mockResolvedValue({
            yo: {
                id: '1',
                usuario: 'admin',
                rol: 'ADMIN',
            },
            usuarios: [],
        })

        // La inicialización recupera la sesión y, al mostrar el panel,
        // ejecuta cargarUsuarios().
        // Volvemos a inicializar con la respuesta configurada.
        // El mock se configura antes de que se resuelva la consulta.
        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('usuarios'),
            {},
        )
    })

    it('cambia el rol mediante la mutación GraphQL de la spec 09', () => {
        const { obtenerElemento, consultar } = prepararPanel()

        const select = {
            value: 'barista',
            getAttribute: vi.fn(() => '42'),
        }

        obtenerElemento('#tabla-usuarios').listeners.change({
            target: {
                closest: vi.fn(() => select),
            },
        })

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('cambiarRol(usuarioId: $usuarioId, rol: $rol)'),
            {
                usuarioId: '42',
                rol: 'BARISTA',
            },
        )
    })

    it('prueba la conexión mediante la mutación GraphQL de la spec 09', () => {
        const { obtenerElemento, consultar } = prepararPanel()

        obtenerElemento('#conexion-host').value = 'localhost'

        obtenerElemento('#form-conexion').listeners.submit({
            preventDefault: vi.fn(),
        })

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('probarConexion(host: $host)'),
            {
                host: 'localhost',
            },
        )
    })

    it('consulta los pedidos mediante GraphQL', async () => {
        const { consultar } = prepararPanel()

        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('query Pedidos'),
            {},
        )
    })

    it('cambia el estado de un pedido mediante GraphQL', () => {
        const { obtenerElemento, consultar } = prepararPanel()

        const select = {
            value: 'EN_PREPARACION',
            getAttribute: vi.fn(() => '15'),
        }

        obtenerElemento('#tabla-pedidos').listeners.change({
            target: {
                closest: vi.fn(() => select),
            },
        })

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('cambiarEstadoPedido'),
            {
                id: '15',
                estado: 'EN_PREPARACION',
            },
        )
    })

    it('maneja errores al cambiar el estado de un pedido', async () => {
        const { obtenerElemento, consultar } = prepararPanel()

        consultar.mockRejectedValueOnce(new Error('Error de prueba'))

        const select = {
            value: 'LISTO',
            getAttribute: vi.fn(() => '15'),
        }

        obtenerElemento('#tabla-pedidos').listeners.change({
            target: {
                closest: vi.fn(() => select),
            },
        })

        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('cambiarEstadoPedido'),
            {
                id: '15',
                estado: 'LISTO',
            },
        )
    })

    it('carga los productos mediante la consulta GraphQL', async () => {
        const { consultar } = prepararPanel()

        await new Promise((resolve) => setTimeout(resolve, 0))

        expect(consultar).toHaveBeenCalledWith(
            expect.stringContaining('query Productos'),
            {},
        )

        expect(consultar.mock.calls.some(([operacion]) =>
            operacion.includes('gramosCafe') &&
            operacion.includes('variedad') &&
            operacion.includes('tamanio') &&
            operacion.includes('precio'),
        )).toBe(true)
    })
})
