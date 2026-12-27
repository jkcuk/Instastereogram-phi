import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
export class Sphere {
    center;
    radius;
    material;
    // Create a sphere with a center, radius, and surface material.
    constructor(center, radius, material) {
        saveGeometryParameters(this, { center, radius });
        this.center = center;
        this.radius = radius;
        this.material = material;
    }
    // Test whether a ray intersects the sphere and return the nearest hit.
    hit(ray, time = 0) {
        const { center, radius } = getGeometryParametersAtTime(this, time);
        // Solve the ray-sphere intersection equation in quadratic form.
        const oc = ray.origin.sub(center);
        const a = ray.direction.dot(ray.direction);
        const b = oc.dot(ray.direction);
        const c = oc.dot(oc) - radius * radius;
        const discriminant = b * b - a * c;
        if (discriminant < 0)
            return null;
        // Use the nearest valid intersection in front of the ray origin.
        const t = (-b - Math.sqrt(discriminant)) / a;
        if (t < 0)
            return null;
        // Return the hit point, surface normal, and the material attached to the sphere.
        const p = ray.at(t);
        const normal = p.sub(center).normalize();
        return { t, p, normal, material: this.material };
    }
}
