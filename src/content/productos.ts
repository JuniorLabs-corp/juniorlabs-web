/**
 * Productos propios de JuniorLabs. Se muestran en el carrusel de la home (#productos) y de /productos,
 * en el orden de este arreglo.
 *
 * Para publicar uno se agrega un elemento. Con un solo producto se ve una tarjeta destacada;
 * las flechas aparecen solas a partir del segundo.
 */
import type { ImageMetadata } from 'astro';
import vitralClaro from '../assets/productos/vitral-claro.png';
import vitralOscuro from '../assets/productos/vitral-oscuro.png';

export interface Producto {
	/** Identificador estable. */
	id: string;
	name: string;
	description: string;
	/** Landing del producto. */
	href: string;
	linkLabel: string;
	/** Captura del inicio de su landing. `dark` es opcional: sin ella se usa la clara en los dos temas. */
	preview: { light: ImageMetadata; dark?: ImageMetadata; alt: string };
}

export const productos: Producto[] = [
	{
		id: 'vitral',
		name: 'Vitral',
		description:
			'Expediente clínico electrónico para consultorios. Cada profesional de la salud arma sus plantillas según su especialidad y las ajusta para cada paciente.',
		href: 'https://vitralsalud.com.mx',
		linkLabel: 'Conocer Vitral',
		preview: {
			light: vitralClaro,
			dark: vitralOscuro,
			alt: 'Página de inicio de Vitral con el título «El expediente clínico que se arma a tu medida».',
		},
	},
];
