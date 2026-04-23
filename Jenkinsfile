def buildFrontendService(serviceName) {
    dir("frontend/${serviceName}") {
        sh '''
            set -e

            if [ -f package-lock.json ]; then
                echo "Using npm ci"
                npm ci --legacy-peer-deps --no-audit --no-fund
            else
                echo "No lockfile, using npm install"
                npm install --legacy-peer-deps --no-audit --no-fund
            fi

            npm run build:webpack
        '''
    }
}

def buildBackendService(serviceName, useExtraPackages = false) {
    dir("backend/${serviceName}") {
        sh """
            set -e
            npm ci --legacy-peer-deps --no-audit --no-fund
            
            ${useExtraPackages ? '''
            npm install copy-webpack-plugin
            npm install webpack-node-externals
            npm install babel-loader @babel/core @babel/preset-env --save-dev
            ''' : ''}
            
            npm run build
        """
    }
}

pipeline {
    agent { label 'agent-127' }
    
    options {
        skipDefaultCheckout(true)
        timestamps()
        timeout(time: 2, unit: 'HOURS')
    }
    
    parameters {
        choice(
            name: 'BUILD_TYPE',
            choices: ['Both', 'Frontend Only', 'Backend Only'],
            description: 'Select what to build'
        )
        
        string(
            name: 'VERSION',
            defaultValue: '2.2.17',
            description: 'Enter release version (matches docker-compose version)'
        )
        
        string(
            name: 'CYB_MF_HOST_IP',
            defaultValue: '192.168.0.127',
            description: 'Frontend Host IP'
        )
    }
    
    environment {
        // Frontend
        FRONTEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Frontend"
        FRONTEND_SERVICES = "shared-lib,root-config,root-container,tb-cybersio-ui,tb-thirdParty-ui,tb-rbac"
        
        // Backend
        BACKEND_WORKSPACE = "/home/jenkins/workspace/tb-CyberSIO/Backend"
        BACKEND_SERVICES = "dist-api-gateway,tb-rbac-backend"
        
        // Combined
        VERSION = "${params.VERSION}"
        CYB_MF_HOST_IP = "${params.CYB_MF_HOST_IP}"
        BUILD_TYPE = "${params.BUILD_TYPE}"
        
        // Validation
        ENV_CREDENTIAL_ID = 'cybersio-env'
    }
    
    stages {
        stage('Checkout All Repositories') {
            tools { nodejs 'NodeJS_24.5.0' }
            steps {
                script {
                    // Checkout frontend only if building Frontend or Both
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Frontend Only') {
                        dir('frontend') {
                            checkout scm
                            echo "Building frontend branch: ${env.BRANCH_NAME}"
                        }
                    }
                    
                    // Checkout backend only if building Backend or Both
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Backend Only') {
                        dir('backend/dist-api-gateway') {
                            checkout scm
                        }
                        
                        dir('backend/tb-rbac-backend') {
                            checkout scm
                        }
                    }
                }
            }
        }
        
        stage('Load Backend Environment Variables') {
            when {
                expression { env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Backend Only' }
            }
            steps {
                withCredentials([file(credentialsId: 'cybersio-env', variable: 'ENV_FILE')]) {
                    sh '''
                        echo "Loading backend environment variables..."
                        mkdir -p backend
                        cp $ENV_FILE backend/.env
                        echo "Variables detected:"
                        grep -v '^#' backend/.env | cut -d '=' -f1 | head -20
                    '''
                }
            }
        }
        
        stage('Build All Services') {
            tools { nodejs 'NodeJS_24.5.0' }
            steps {
                script {
                    def parallelBuilds = [:]
                    
                    // Frontend builds
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Frontend Only') {
                        // First build shared-lib (dependency for other frontend services)
                        echo "Building shared-lib first..."
                        buildFrontendService('shared-lib')
                        
                        // Build remaining frontend services in parallel
                        def otherFrontendServices = ["root-config","root-container","tb-cybersio-ui","tb-thirdParty-ui","tb-rbac"]
                        
                        for (svc in otherFrontendServices) {
                            def service = svc
                            parallelBuilds[service] = { buildFrontendService(service) }
                        }
                    }
                    
                    // Backend builds
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Backend Only') {
                        parallelBuilds['dist-api-gateway'] = { buildBackendService('dist-api-gateway', false) }
                        parallelBuilds['tb-rbac-backend'] = { buildBackendService('tb-rbac-backend', true) }
                    }
                    
                    if (parallelBuilds.size() > 0) {
                        echo "Building services in parallel: ${parallelBuilds.keySet()}"
                        parallel parallelBuilds
                    } else {
                        echo "No services selected for building!"
                    }
                }
            }
        }
        
        stage('Prepare Artifacts & Certificates') {
            steps {
                script {
                    // Frontend artifacts
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Frontend Only') {
                        def frontendServicesList = ["shared-lib","root-config","root-container","tb-cybersio-ui","tb-thirdParty-ui","tb-rbac"]
                        
                        sh """
                            set -e
                            
                            # Force clean frontend directory using docker (handles root-owned files)
                            if [ -d "${env.FRONTEND_WORKSPACE}" ]; then
                                echo "Force deleting ${env.FRONTEND_WORKSPACE} using docker..."
                                docker run --rm -v ${env.FRONTEND_WORKSPACE}:/data alpine sh -c "rm -rf /data/*"
                            fi
                            
                            rm -rf ${env.FRONTEND_WORKSPACE}
                            mkdir -p ${env.FRONTEND_WORKSPACE}
                            
                            # Copy frontend artifacts from workspace
                            cd frontend
                            for svc in ${frontendServicesList.join(" ")}; do
                                if [ -d "\$svc/dist" ]; then
                                    mkdir -p ${env.FRONTEND_WORKSPACE}/\$svc
                                    cp -r \$svc/dist ${env.FRONTEND_WORKSPACE}/\$svc/
                                    cp \$svc/Dockerfile ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                    cp \$svc/*.sh ${env.FRONTEND_WORKSPACE}/\$svc/ 2>/dev/null || true
                                else
                                    echo "ERROR: \$svc/dist not found!"
                                    exit 1
                                fi
                            done
                            
                            # Copy root-config JSON files
                            for file in microfrontends.json config.json; do
                                if [ -f "root-config/dist/\$file" ]; then
                                    cp root-config/dist/\$file ${env.FRONTEND_WORKSPACE}/
                                fi
                            done
                            
                            # Generate SSL certificates for each frontend service
                            cd ${env.FRONTEND_WORKSPACE}
                            for svc in ${frontendServicesList.join(" ")}; do
                                if [ -d "\$svc" ]; then
                                    cd \$svc
                                    if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                                        echo "Generating certificate for \$svc"
                                        openssl req -x509 -nodes -days 365 \\
                                        -newkey rsa:2048 \\
                                        -keyout key.pem \\
                                        -out certificate.pem \\
                                        -subj "/C=IN/ST=TN/L=Chennai/O=Cybersio/OU=DevOps/CN=localhost"
                                    fi
                                    cd ..
                                fi
                            done
                            
                            echo "Frontend artifacts prepared successfully"
                        """
                    }
                    
                    // Backend artifacts
                    if (env.BUILD_TYPE == 'Both' || env.BUILD_TYPE == 'Backend Only') {
                        def backendConfigs = [
                            [name: 'dist-api-gateway', pipeline: 'cybersio-microservice-dist-api'],
                            [name: 'tb-rbac-backend', pipeline: 'cybersio-microservice-rbac']
                        ]
                        
                        for (backend in backendConfigs) {
                            def service = backend.name
                            def pipelineName = backend.pipeline
                            def versionFolder = "${env.BACKEND_WORKSPACE}/${pipelineName}-${params.VERSION}"
                            
                            sh """
                                set -e
                                
                                # Create artifact directory
                                echo "Preparing artifacts for ${service}..."
                                rm -rf ${versionFolder}
                                mkdir -p ${versionFolder}
                                
                                # Copy artifacts from workspace
                                cp -r backend/${service}/dist ${versionFolder}/
                                cp backend/${service}/Dockerfile ${versionFolder}/ 2>/dev/null || true
                                
                                # Copy docker-compose if exists
                                if [ -f "backend/${service}/docker-compose.yaml" ]; then
                                    cp backend/${service}/docker-compose.yaml ${versionFolder}/
                                fi
                                
                                # Copy environment file
                                cp backend/.env ${versionFolder}/.env
                                
                                # Validate artifacts
                                if [ ! -d "${versionFolder}/dist" ]; then
                                    echo "ERROR: dist not found for ${service}!"
                                    exit 1
                                fi
                                
                                # Generate SSL certificates for backend
                                cd ${versionFolder}
                                if [ ! -f certificate.pem ] || [ ! -f key.pem ]; then
                                    echo "Generating certificate for ${service}"
                                    openssl req -x509 -nodes -days 365 \\
                                    -newkey rsa:2048 \\
                                    -keyout key.pem \\
                                    -out certificate.pem \\
                                    -subj "/C=IN/ST=TN/L=Chennai/O=Cybersio/OU=DevOps/CN=localhost"
                                fi
                                
                                echo "${service} artifacts prepared successfully at ${versionFolder}"
                            """
                        }
                    }
                }
            }
        }
        
        stage('Docker Build All Services') {
            steps {
                script {
                    // Copy combined docker-compose.yaml to workspace
                    sh """
                        # Check if docker-compose.yaml exists in current directory
                        if [ -f "docker-compose.yaml" ]; then
                            cp docker-compose.yaml ${env.FRONTEND_WORKSPACE}/docker-compose.yaml
                            echo "Combined docker-compose.yaml copied to frontend workspace"
                        else
                            echo "ERROR: docker-compose.yaml not found!"
                            echo "Please ensure docker-compose.yaml is in the workspace root"
                            exit 1
                        fi
                    """
                    
                    // Build all containers using combined compose file
                    sh """
                        cd ${env.FRONTEND_WORKSPACE}
                        echo "========================================="
                        echo "Building all Docker images"
                        echo "========================================="
                        echo "Version: ${params.VERSION}"
                        echo "Host IP: ${env.CYB_MF_HOST_IP}"
                        echo "Working directory: \$(pwd)"
                        echo ""
                        echo "Docker images to be built:"
                        
                        if [ "${env.BUILD_TYPE}" = "Both" ] || [ "${env.BUILD_TYPE}" = "Frontend Only" ]; then
                            echo "  - shared-lib:${params.VERSION}"
                            echo "  - root-config:${params.VERSION}"
                            echo "  - root-container:${params.VERSION}"
                            echo "  - tb-cybersio-ui:${params.VERSION}"
                            echo "  - tb-thirdparty-ui:${params.VERSION}"
                            echo "  - tb-rbac:${params.VERSION}"
                        fi
                        
                        if [ "${env.BUILD_TYPE}" = "Both" ] || [ "${env.BUILD_TYPE}" = "Backend Only" ]; then
                            echo "  - dist-api-gateway:${params.VERSION}"
                            echo "  - tb-rbac-backend:${params.VERSION}"
                        fi
                        
                        echo ""
                        
                        DOCKER_BUILDKIT=0 CYB_MF_HOST_IP=${env.CYB_MF_HOST_IP} VERSION=${params.VERSION} \\
                        docker compose -f docker-compose.yaml build --parallel
                        
                        echo ""
                        echo "========================================="
                        echo "Docker images built successfully"
                        echo "========================================="
                        docker images | grep "cybersio" | grep "${params.VERSION}"
                    """
                }
            }
        }
        
        stage('Run & Validate Containers') {
            steps {
                withCredentials([file(credentialsId: env.ENV_CREDENTIAL_ID, variable: 'ENV_FILE')]) {
                    script {
                        sh """
                            #!/bin/bash
                            set -e

                            echo "======================================"
                            echo "Running Containers for Validation"
                            echo "======================================"
                            echo "Build Type: ${env.BUILD_TYPE}"
                            echo "Version: ${params.VERSION}"
                            echo ""

                            if [ ! -f "$ENV_FILE" ]; then
                                echo "❌ ENV file not found!"
                                exit 1
                            fi

                            # ========================================
                            # CLEANUP EXISTING CONTAINERS
                            # ========================================
                            echo "--------------------------------------"
                            echo "Cleaning up existing containers..."
                            echo "--------------------------------------"
                            
                            # Clean up all containers
                            docker ps -a --format '{{.Names}}' | while read container; do
                                echo "Removing container: \$container"
                                docker rm -f "\$container" 2>/dev/null || true
                            done
                            
                            echo "✅ Cleanup completed"
                            
                            # ========================================
                            # START VALIDATION
                            # ========================================
                            FAILED=0
                            
                            # Use the main docker-compose file
                            COMPOSE_FILE="${env.FRONTEND_WORKSPACE}/docker-compose.yaml"
                            
                            if [ ! -f "\$COMPOSE_FILE" ]; then
                                echo "❌ docker-compose.yaml not found at \$COMPOSE_FILE"
                                exit 1
                            fi
                            
                            echo "Using compose file: \$COMPOSE_FILE"
                            
                            # Clean up compose-specific resources
                            cd ${env.FRONTEND_WORKSPACE}
                            docker compose -f "\$COMPOSE_FILE" down --remove-orphans --volumes 2>/dev/null || true
                            
                            # Start services based on build type
                            echo "Starting containers for ${env.BUILD_TYPE}..."
                            
                            if [ "${env.BUILD_TYPE}" = "Both" ]; then
                                # Start all services
                                docker compose -f "\$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --remove-orphans
                            elif [ "${env.BUILD_TYPE}" = "Frontend Only" ]; then
                                # Start only frontend services
                                docker compose -f "\$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --remove-orphans \
                                    shared-lib root-config root-container tb-cybersio-ui tb-thirdparty-ui tb-rbac
                            elif [ "${env.BUILD_TYPE}" = "Backend Only" ]; then
                                # Start only backend services
                                docker compose -f "\$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --remove-orphans \
                                    dist-api-gateway tb-rbac-backend
                            fi
                            
                            sleep 10
                            
                            echo "--------------------------------------"
                            echo "Fetching container list..."
                            echo "--------------------------------------"
                            
                            CONTAINER_NAMES=$(docker compose -f "\$COMPOSE_FILE" ps -a --format "{{.Name}}")
                            
                            if [ -z "\$CONTAINER_NAMES" ]; then
                                echo "❌ No containers found for compose!"
                                exit 1
                            fi
                            
                            echo "Containers detected:"
                            echo "\$CONTAINER_NAMES"
                            
                            echo "--------------------------------------"
                            echo "Validating containers..."
                            echo "--------------------------------------"
                            
                            for cname in \$CONTAINER_NAMES; do
                                SECONDS_WAITED=0
                                MAX_WAIT=90
                                INTERVAL=5
                            
                                while true; do
                                    STATUS=\$(docker inspect -f '{{.State.Status}}' "\$cname")
                                    
                                    echo "🔍 \$cname → Status=\$STATUS"
                                    
                                    if [ "\$STATUS" = "exited" ] || [ "\$STATUS" = "restarting" ] || [ "\$STATUS" = "dead" ]; then
                                        echo "❌ \$cname is in bad state: \$STATUS"
                                        FAILED=1
                                        
                                        echo "----- LOGS: \$cname -----"
                                        docker logs --tail 50 "\$cname" || true
                                        echo "------------------------"
                                        
                                        break
                                    fi
                                    
                                    if [ "\$STATUS" = "running" ]; then
                                        echo "✅ \$cname is running"
                                        break
                                    fi
                                    
                                    if [ "\$STATUS" = "created" ]; then
                                        echo "⏳ \$cname is created, waiting to start..."
                                    fi
                                    
                                    if [ "\$SECONDS_WAITED" -ge "\$MAX_WAIT" ]; then
                                        echo "❌ \$cname did not become running in \$MAX_WAIT seconds"
                                        FAILED=1
                                        
                                        echo "----- LOGS: \$cname -----"
                                        docker logs --tail 50 "\$cname" || true
                                        echo "------------------------"
                                        
                                        break
                                    fi
                                    
                                    echo "⏳ Waiting... (\$SECONDS_WAITED/\$MAX_WAIT)"
                                    sleep \$INTERVAL
                                    SECONDS_WAITED=\$((SECONDS_WAITED+INTERVAL))
                                done
                            done
                            
                            echo "======================================"
                            echo "Final Container Status"
                            echo "======================================"
                            docker ps -a
                            
                            if [ "\$FAILED" -eq 1 ]; then
                                echo "======================================"
                                echo "❌ VALIDATION FAILED"
                                echo "======================================"
                                exit 1
                            fi
                            
                            echo "======================================"
                            echo "✅ ALL SERVICES RUNNING SUCCESSFULLY"
                            echo "======================================"
                        """
                    }
                }
            }
        }
    }
    
    post {
        success {
            echo """
                🎉 SUCCESS: ${env.BUILD_TYPE} build completed for version ${params.VERSION}
                📍 All services built on agent-127 (192.168.0.127)
                ✅ Validation completed successfully for ${env.BUILD_TYPE}
            """
        }
        failure {
            echo """
                ❌ FAILURE: ${env.BUILD_TYPE} build failed for version ${params.VERSION}
                Please check the logs above for details.
            """
        }
        always {
            cleanWs()
        }
    }
}
