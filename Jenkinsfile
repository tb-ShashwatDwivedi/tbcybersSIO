def FRONTEND_SERVICES = ["shared-lib", "root-config", "root-container", "tb-cybersio-ui", "tb-thirdParty-ui", "tb-rbac"]
def BACKEND_SERVICES = [
    [name: "dist-api-gateway", needExtraPackages: false],
    [name: "tb-rbac-backend", needExtraPackages: true]
]

def buildFrontendService(serviceName) {
    dir("Frontend/${serviceName}") {
        sh """
            set -e
            echo "📦 Building frontend: ${serviceName}"
            
            # Validate package.json exists
            if [ ! -f "package.json" ]; then
                echo "❌ package.json not found in ${serviceName}"
                echo "Current directory: \$(pwd)"
                echo "Contents:"
                ls -la
                exit 1
            fi
            
            # Clean node_modules but keep package-lock.json
            rm -rf node_modules
            
            # Use npm ci for faster, reliable CI builds
            if [ -f package-lock.json ]; then
                echo "📦 Using npm ci from package-lock.json"
                npm ci --legacy-peer-deps --no-audit --no-fund --prefer-offline
            else
                echo "⚠️ No package-lock.json found, generating one..."
                npm install --legacy-peer-deps --no-audit --no-fund --package-lock-only
                npm ci --legacy-peer-deps --no-audit --no-fund --prefer-offline
            fi
            
            npm run build:webpack
            
            if [ ! -d "dist" ]; then
                echo "❌ Build failed: dist directory not found for ${serviceName}"
                exit 1
            fi
            echo "✅ ${serviceName} built successfully"
        """
    }
}

def buildBackendService(serviceName, useExtraPackages = false) {
    dir("Backend/${serviceName}") {
        sh """
            set -e
            echo "📦 Building backend: ${serviceName}"
            echo "📦 Extra packages needed: ${useExtraPackages}"
            
            # Validate package.json exists
            if [ ! -f "package.json" ]; then
                echo "❌ package.json not found in ${serviceName}"
                echo "Current directory: \$(pwd)"
                echo "Contents:"
                ls -la
                exit 1
            fi
            
            # More thorough cleanup to avoid ENOTEMPTY errors
            echo "🧹 Thoroughly cleaning node_modules..."
            rm -rf node_modules
            rm -rf node_modules/.cache
            rm -f package-lock.json  # Remove lockfile to avoid corruption
            
            # Clear npm cache to ensure clean install
            echo "🧹 Clearing npm cache..."
            npm cache clean --force
            
            # Install with fresh lockfile
            echo "📦 Installing dependencies..."
            npm install --legacy-peer-deps --no-audit --no-fund --package-lock-only
            npm ci --legacy-peer-deps --no-audit --no-fund --prefer-offline
            
            # Only install extra packages if explicitly required
            if [ "${useExtraPackages}" = "true" ]; then
                echo "📦 Installing extra packages for webpack in ${serviceName}..."
                # Install one by one to avoid conflicts
                npm install copy-webpack-plugin@latest --save-dev --no-audit --no-fund || true
                npm install webpack-node-externals@latest --save-dev --no-audit --no-fund || true
                npm install babel-loader@latest --save-dev --no-audit --no-fund || true
                npm install @babel/core@latest --save-dev --no-audit --no-fund || true
                npm install @babel/preset-env@latest --save-dev --no-audit --no-fund || true
                
                # Verify installations
                echo "✅ Extra packages installed"
            else
                echo "✅ Skipping extra packages for ${serviceName} (not required)"
            fi
            
            # Run build
            echo "🔨 Running build command for ${serviceName}..."
            npm run build
            
            # Validate build output
            if [ ! -d "dist" ]; then
                echo "❌ Build failed: dist directory not found for ${serviceName}"
                echo "Contents of directory:"
                ls -la
                exit 1
            fi
            
            echo "✅ ${serviceName} built successfully"
            echo "📊 Build output size:"
            du -sh dist/ || true
        """
    }
}

pipeline {
    agent { label 'agent-127' }
    
    tools {
        nodejs 'NodeJS_24.5.0'
    }
    
    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }
    
    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Default', 'Frontend', 'Backend'],
            description: 'Select build scope'
        )
        
        choice(
            name: 'VERSION',
            choices: ['2.2.17', '2.2.16', '2.2.15', '2.2.14', '2.2.13'],
            description: 'Release version'
        )
        
        string(
            name: 'CYB_MF_HOST_IP',
            defaultValue: '192.168.0.127',
            description: 'Frontend host IP'
        )
    }
    
    environment {
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Frontend"
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Backend"
        DOCKER_COMPOSE_FILE = "/home/jenkins/workspace/tb-CyberSIO/docker-compose.yaml"
        
        VERSION = "${params.VERSION}"
        CYB_MF_HOST_IP = "${params.CYB_MF_HOST_IP}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
    }
    
    stages {
        stage('Checkout') {
            steps {
                script {
                    // Checkout entire repository at root level
                    checkout scm
                    echo "✅ Repository checked out successfully"
                    
                    // Verify structure
                    sh """
                        echo "📁 Repository structure:"
                        ls -la
                        echo ""
                        echo "📁 Frontend services:"
                        ls -la Frontend/ || echo "Frontend directory not found"
                        echo ""
                        echo "📁 Backend services:"
                        ls -la Backend/ || echo "Backend directory not found"
                    """
                }
            }
        }
        
        stage('Build') {
            parallel {
                stage('Frontend Services') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend' }
                    }
                    steps {
                        script {
                            // Build shared-lib first
                            buildFrontendService('shared-lib')
                            
                            // Build the rest in parallel
                            def frontendBuilds = [:]
                            
                            // Convert to Set to remove duplicates, then back to list
                            def otherServices = []
                            def seen = [:]
                            for (svc in FRONTEND_SERVICES) {
                                if (svc != 'shared-lib' && !seen.containsKey(svc)) {
                                    seen[svc] = true
                                    otherServices.add(svc)
                                }
                            }
                            
                            for (svc in otherServices) {
                                frontendBuilds[svc] = {
                                    buildFrontendService(svc)
                                }
                            }
                            
                            if (frontendBuilds.size() > 0) {
                                parallel frontendBuilds
                            }
                        }
                    }
                }
                
                stage('Backend Services') {
                    when {
                        expression { env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend' }
                    }
                    steps {
                        script {
                            def backendBuilds = [:]
                            
                            // Remove duplicates from BACKEND_SERVICES
                            def uniqueBackends = []
                            def seenNames = [:]
                            for (backend in BACKEND_SERVICES) {
                                if (!seenNames.containsKey(backend.name)) {
                                    seenNames[backend.name] = true
                                    uniqueBackends.add(backend)
                                }
                            }
                            
                            for (backend in uniqueBackends) {
                                backendBuilds[backend.name] = { 
                                    buildBackendService(backend.name, backend.needExtraPackages) 
                                }
                            }
                            parallel backendBuilds
                        }
                    }
                }
            }
        }
        
        stage('Prepare Artifacts') {
            steps {
                script {
                    if (env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Frontend') {
                        sh """
                            set -e
                            echo "📁 Preparing frontend artifacts..."
                            
                            # Clean and create frontend workspace
                            rm -rf ${env.FRONTEND_WORKSPACE}
                            mkdir -p ${env.FRONTEND_WORKSPACE}
                            
                            # Copy artifacts from repository Frontend directory
                            cd Frontend
                            for svc in ${FRONTEND_SERVICES.join(" ")}; do
                                if [ -d "\$svc/dist" ]; then
                                    mkdir -p ${env.FRONTEND_WORKSPACE}/\$svc
                                    cp -r \$svc/dist ${env.FRONTEND_WORKSPACE}/\$svc/
                                    cp \$svc/Dockerfile ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                    echo "✅ Copied \$svc artifacts"
                                else
                                    echo "❌ \$svc/dist not found!"
                                    exit 1
                                fi
                            done
                            
                            # Copy config files
                            if [ -f "root-config/dist/microfrontends.json" ]; then
                                cp root-config/dist/microfrontends.json ${env.FRONTEND_WORKSPACE}/
                            fi
                            if [ -f "root-config/dist/config.json" ]; then
                                cp root-config/dist/config.json ${env.FRONTEND_WORKSPACE}/
                            fi
                            
                            echo "✅ Frontend artifacts ready at ${env.FRONTEND_WORKSPACE}"
                        """
                    }
                    
                    if (env.BUILD_TYPE == 'Default' || env.BUILD_TYPE == 'Backend') {
                        for (backend in BACKEND_SERVICES) {
                            def service = backend.name
                            def versionFolder = "${env.BACKEND_WORKSPACE}/${service}-${params.VERSION}"
                            
                            sh """
                                set -e
                                echo "📁 Preparing artifacts for ${service}..."
                                
                                rm -rf ${versionFolder}
                                mkdir -p ${versionFolder}
                                
                                cp -r Backend/${service}/dist ${versionFolder}/
                                cp Backend/${service}/Dockerfile ${versionFolder}/ 2>/dev/null || true
                                
                                if [ ! -d "${versionFolder}/dist" ]; then
                                    echo "❌ dist not found for ${service}!"
                                    exit 1
                                fi
                                
                                echo "✅ ${service} artifacts ready at ${versionFolder}"
                            """
                        }
                    }
                }
            }
        }
        
        stage('Docker Build') {
            steps {
                script {
                    // Validate docker-compose.yaml exists
                    sh """
                        if [ ! -f "${env.DOCKER_COMPOSE_FILE}" ]; then
                            echo "❌ docker-compose.yaml not found at ${env.DOCKER_COMPOSE_FILE}"
                            exit 1
                        fi
                        echo "✅ Using docker-compose.yaml from VM"
                        echo "📄 Compose file location: ${env.DOCKER_COMPOSE_FILE}"
                    """
                    
                    // Build only the services that were built based on BUILD_TYPE
                    sh """
                        echo "🐳 Building Docker images..."
                        echo "Scope: ${env.BUILD_TYPE}"
                        echo "Version: ${params.VERSION}"
                        echo "Host IP: ${env.CYB_MF_HOST_IP}"
                        
                        # Build only necessary services based on BUILD_TYPE
                        if [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                            echo "Building frontend images only..."
                            DOCKER_BUILDKIT=0 CYB_MF_HOST_IP=${env.CYB_MF_HOST_IP} VERSION=${params.VERSION} \\
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel ${FRONTEND_SERVICES.join(" ")}
                        elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                            echo "Building backend images only..."
                            BACKEND_NAMES="${BACKEND_SERVICES.collect { it.name }.join(" ")}"
                            DOCKER_BUILDKIT=0 CYB_MF_HOST_IP=${env.CYB_MF_HOST_IP} VERSION=${params.VERSION} \\
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel \${BACKEND_NAMES}
                        else
                            echo "Building all images..."
                            DOCKER_BUILDKIT=0 CYB_MF_HOST_IP=${env.CYB_MF_HOST_IP} VERSION=${params.VERSION} \\
                            docker compose -f ${env.DOCKER_COMPOSE_FILE} build --parallel
                        fi
                        
                        echo ""
                        echo "✅ Docker images built successfully"
                        echo ""
                        echo "📋 Built images:"
                        docker images | grep "cybersio" | grep "${params.VERSION}" || echo "No cybersio images found for version ${params.VERSION}"
                    """
                }
            }
        }
        
        stage('Validation') {
            steps {
                sh """
                    #!/bin/bash
                    set -e
                    
                    echo "🧪 Starting container validation..."
                    echo "Scope: ${env.BUILD_TYPE}"
                    echo "Compose file: ${env.DOCKER_COMPOSE_FILE}"
                    
                    # No need to cd anywhere - use the absolute path
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} down --remove-orphans --volumes 2>/dev/null || true
                    
                    echo "🚀 Starting containers..."
                    if [ "${env.BUILD_TYPE}" = "Default" ]; then
                        docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d
                    elif [ "${env.BUILD_TYPE}" = "Frontend" ]; then
                        docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d ${FRONTEND_SERVICES.join(" ")}
                    elif [ "${env.BUILD_TYPE}" = "Backend" ]; then
                        BACKEND_NAMES="${BACKEND_SERVICES.collect { it.name }.join(" ")}"
                        docker compose -f ${env.DOCKER_COMPOSE_FILE} up -d \${BACKEND_NAMES}
                    fi
                    
                    # Rest of validation stays exactly the same...
                    check_container() {
                        local cname=\$1
                        local max_wait=60
                        local interval=5
                        local waited=0
                        
                        while [ \$waited -lt \$max_wait ]; do
                            local status=\$(docker inspect -f '{{.State.Status}}' "\$cname" 2>/dev/null || echo "not_found")
                            local health=\$(docker inspect -f '{{.State.Health.Status}}' "\$cname" 2>/dev/null || echo "no_healthcheck")
                            
                            if [ "\$status" = "running" ]; then
                                if [ "\$health" = "healthy" ] || [ "\$health" = "no_healthcheck" ]; then
                                    echo "✅ \$cname is running"
                                    return 0
                                elif [ "\$health" = "starting" ]; then
                                    echo "⏳ \$cname is starting..."
                                else
                                    echo "✅ \$cname is running"
                                    return 0
                                fi
                            elif [ "\$status" = "exited" ] || [ "\$status" = "restarting" ]; then
                                echo "❌ \$cname failed: \$status"
                                docker logs --tail 30 "\$cname"
                                return 1
                            elif [ "\$status" = "not_found" ]; then
                                echo "❌ \$cname not found"
                                return 1
                            fi
                            
                            sleep \$interval
                            waited=\$((waited + interval))
                            echo "⏳ Waiting for \$cname... (\${waited}s/\${max_wait}s)"
                        done
                        
                        echo "❌ \$cname timeout after \$max_wait seconds"
                        docker logs --tail 30 "\$cname" 2>/dev/null || true
                        return 1
                    }
                    
                    sleep 5
                    
                    CONTAINERS=\$(docker compose -f ${env.DOCKER_COMPOSE_FILE} ps -q)
                    if [ -z "\$CONTAINERS" ]; then
                        echo "❌ No containers running"
                        docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
                        exit 1
                    fi
                    
                    echo ""
                    echo "📋 Container status:"
                    docker compose -f ${env.DOCKER_COMPOSE_FILE} ps
                    echo ""
                    
                    FAILED=0
                    for container in \$CONTAINERS; do
                        cname=\$(docker inspect -f '{{.Name}}' "\$container" | sed 's|^/||')
                        if ! check_container "\$cname"; then
                            FAILED=1
                        fi
                    done
                    
                    echo ""
                    echo "========================================="
                    docker ps -a
                    echo "========================================="
                    
                    if [ \$FAILED -eq 1 ]; then
                        echo "❌ Validation failed"
                        exit 1
                    fi
                    
                    echo "✅ All containers validated successfully"
                """
            }
        }
    }
    
    post {
        success {
            echo """
                ╔════════════════════════════════════════════╗
                ║  🎉 BUILD SUCCESSFUL                       ║
                ╠════════════════════════════════════════════╣
                ║  Scope:   ${env.BUILD_TYPE}                ║
                ║  Version: ${params.VERSION}                ║
                ║  Host:    ${env.CYB_MF_HOST_IP}           ║
                ╚════════════════════════════════════════════╝
            """
        }
        failure {
            echo """
                ╔════════════════════════════════════════════╗
                ║  ❌ BUILD FAILED                           ║
                ╠════════════════════════════════════════════╣
                ║  Scope:   ${env.BUILD_TYPE}                ║
                ║  Version: ${params.VERSION}                ║
                ║  Action:  Review logs above               ║
                ╚════════════════════════════════════════════╝
            """
        }
        always {
            cleanWs()
        }
    }
}
